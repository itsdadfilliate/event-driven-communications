import { db } from '../lib/db.js'
import { webhookEventQueue } from '../lib/queue.js'
import { messagingService } from '../services/messaging.service.js'
import { voiceService } from '../services/voice.service.js'
import { logger } from '../lib/logger.js'
import crypto from 'node:crypto'

// ─── Webhook Ingestion ─────────────────────────────────────────────────────────

export async function ingestWebhookEvent(data: {
  source: string
  eventType: string
  rawPayload: Record<string, unknown>
  signature?: string
}): Promise<{ id: string; duplicate: boolean }> {
  // Content-based dedup: hash the payload to detect truly duplicate deliveries
  const payloadHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(data.rawPayload))
    .digest('hex')

  const dedupeKey = `${data.source}:${data.eventType}:${payloadHash}`

  // Check for duplicate
  const existing = await db.webhookEvent.findFirst({
    where: {
      source: data.source,
      eventType: data.eventType,
      // If you store dedupeKey in metadata:
      rawPayload: { path: ['_dedupeKey'], equals: dedupeKey },
    },
    select: { id: true },
  })

  if (existing) {
    logger.info({ dedupeKey, id: existing.id }, 'Duplicate webhook event; skipping')
    return { id: existing.id, duplicate: true }
  }

  const event = await db.webhookEvent.create({
    data: {
      source: data.source,
      eventType: data.eventType,
      rawPayload: { ...data.rawPayload, _dedupeKey: dedupeKey },
      signature: data.signature,
      status: 'PENDING',
    },
  })

  // Enqueue for async processing
  await webhookEventQueue.add(
    'process-webhook',
    {
      webhookEventId: event.id,
      source: data.source,
      eventType: data.eventType,
      payload: data.rawPayload,
    },
    { jobId: event.id },
  )

  logger.info({ webhookEventId: event.id, source: data.source, eventType: data.eventType }, 'Webhook event ingested')
  return { id: event.id, duplicate: false }
}

// ─── Webhook Event Processor ───────────────────────────────────────────────────

export async function processWebhookEvent(
  webhookEventId: string,
  source: string,
  eventType: string,
  payload: Record<string, unknown>,
) {
  // Mark as processing
  await db.webhookEvent.update({
    where: { id: webhookEventId },
    data: {
      status: 'PROCESSING',
      attempts: { increment: 1 },
    },
  })

  try {
    await routeWebhookEvent(source, eventType, payload)

    await db.webhookEvent.update({
      where: { id: webhookEventId },
      data: { status: 'PROCESSED', processedAt: new Date() },
    })

    logger.info({ webhookEventId, source, eventType }, 'Webhook event processed')
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown error'

    const event = await db.webhookEvent.findUnique({
      where: { id: webhookEventId },
      select: { attempts: true },
    })

    const isDead = (event?.attempts ?? 0) >= 3

    await db.webhookEvent.update({
      where: { id: webhookEventId },
      data: {
        status: isDead ? 'DEAD_LETTERED' : 'FAILED',
        errorMessage,
      },
    })

    logger.error({ err, webhookEventId, source, eventType }, 'Webhook processing failed')
    throw err // Let BullMQ retry
  }
}

// ─── Event Routing ─────────────────────────────────────────────────────────────

async function routeWebhookEvent(
  source: string,
  eventType: string,
  payload: Record<string, unknown>,
) {
  switch (source) {
    case 'twilio':
      return routeTwilioEvent(eventType, payload)
    case 'vonage':
      return routeVonageEvent(eventType, payload)
    default:
      logger.warn({ source, eventType }, 'Unknown webhook source; ignoring')
  }
}

async function routeTwilioEvent(eventType: string, payload: Record<string, unknown>) {
  switch (eventType) {
    case 'message.status':
      await messagingService.handleStatusUpdate({
        externalId: payload['MessageSid'] as string,
        status: mapTwilioMessageStatus(payload['MessageStatus'] as string),
        errorCode: payload['ErrorCode'] as string | undefined,
        errorMessage: payload['ErrorMessage'] as string | undefined,
      })
      break

    case 'call.status':
      await voiceService.handleCallEvent({
        externalId: payload['CallSid'] as string,
        eventType: 'status_update',
        status: mapTwilioCallStatus(payload['CallStatus'] as string),
        duration: payload['CallDuration'] ? parseInt(payload['CallDuration'] as string) : undefined,
        recordingUrl: payload['RecordingUrl'] as string | undefined,
      })
      break

    case 'message.inbound':
      // Handle inbound SMS
      await handleInboundMessage(payload)
      break

    default:
      logger.info({ eventType }, 'Unhandled Twilio event type')
  }
}

async function routeVonageEvent(eventType: string, payload: Record<string, unknown>) {
  // Vonage / Nexmo event routing
  switch (eventType) {
    case 'message-event':
      logger.info({ payload }, 'Vonage message event')
      break
    default:
      logger.info({ eventType }, 'Unhandled Vonage event type')
  }
}

async function handleInboundMessage(payload: Record<string, unknown>) {
  const { db } = await import('../lib/db.js')

  await db.message.create({
    data: {
      direction: 'INBOUND',
      channel: 'SMS',
      from: payload['From'] as string,
      to: payload['To'] as string,
      body: payload['Body'] as string | undefined,
      status: 'RECEIVED',
      externalId: payload['MessageSid'] as string,
    },
  })
}

// ─── Status Mappers ────────────────────────────────────────────────────────────

function mapTwilioMessageStatus(status: string): string {
  const map: Record<string, string> = {
    queued: 'QUEUED',
    sending: 'SENDING',
    sent: 'SENT',
    delivered: 'DELIVERED',
    failed: 'FAILED',
    undelivered: 'UNDELIVERED',
    received: 'RECEIVED',
  }
  return map[status] ?? 'QUEUED'
}

function mapTwilioCallStatus(status: string): string {
  const map: Record<string, string> = {
    initiated: 'INITIATED',
    ringing: 'RINGING',
    'in-progress': 'IN_PROGRESS',
    completed: 'COMPLETED',
    busy: 'BUSY',
    failed: 'FAILED',
    'no-answer': 'NO_ANSWER',
    canceled: 'CANCELED',
  }
  return map[status] ?? 'INITIATED'
}
