import { Worker } from 'bullmq'
import { redisConnection, QUEUE_NAMES } from '../lib/queue.js'
import { logger } from '../lib/logger.js'
import { processWebhookEvent } from '../events/processor.js'
import { aiAgentService } from '../services/ai-agent.service.js'
import type {
  OutboundMessageJob,
  WebhookEventJob,
  AIWorkflowRunJob,
  VoiceEventJob,
} from '../types/index.js'

// ─── Outbound Messages Worker ──────────────────────────────────────────────────

export const outboundMessageWorker = new Worker<OutboundMessageJob>(
  QUEUE_NAMES.OUTBOUND_MESSAGES,
  async (job) => {
    const { messageId, to, from, body, channel, idempotencyKey } = job.data
    const log = logger.child({ jobId: job.id, messageId, channel })

    log.info('Processing outbound message')

    // Update status to SENDING
    const { db } = await import('../lib/db.js')
    await db.message.update({
      where: { id: messageId },
      data: { status: 'SENDING' },
    })

    try {
      // ─── Provider dispatch ──────────────────────────────────────────────────
      // Replace this block with your actual provider SDK call:
      // e.g. twilio.messages.create({ to, from, body })
      // The external ID returned should be stored back on the message.

      const externalId = `EXT_${Date.now()}_${messageId.slice(0, 8)}`

      // Simulate provider latency
      await new Promise((r) => setTimeout(r, 50))

      await db.message.update({
        where: { id: messageId },
        data: {
          status: 'SENT',
          externalId,
          sentAt: new Date(),
        },
      })

      log.info({ externalId }, 'Message sent to provider')
    } catch (err) {
      await db.message.update({
        where: { id: messageId },
        data: {
          status: 'FAILED',
          errorMessage: err instanceof Error ? err.message : 'Provider error',
        },
      })
      throw err // triggers BullMQ retry
    }
  },
  {
    connection: redisConnection,
    concurrency: 20,
    limiter: { max: 50, duration: 1_000 }, // 50 msg/s rate limit
  },
)

outboundMessageWorker.on('completed', (job) => {
  logger.info({ jobId: job.id }, 'Outbound message job completed')
})

outboundMessageWorker.on('failed', (job, err) => {
  logger.error({ jobId: job?.id, err }, 'Outbound message job failed')
})

// ─── Webhook Events Worker ─────────────────────────────────────────────────────

export const webhookEventWorker = new Worker<WebhookEventJob>(
  QUEUE_NAMES.WEBHOOK_EVENTS,
  async (job) => {
    const { webhookEventId, source, eventType, payload } = job.data
    logger.info({ jobId: job.id, webhookEventId, source, eventType }, 'Processing webhook event')
    await processWebhookEvent(webhookEventId, source, eventType, payload)
  },
  {
    connection: redisConnection,
    concurrency: 10,
  },
)

webhookEventWorker.on('failed', (job, err) => {
  logger.error({ jobId: job?.id, err }, 'Webhook event job failed')
})

// ─── AI Workflow Worker ────────────────────────────────────────────────────────

export const aiWorkflowWorker = new Worker<AIWorkflowRunJob>(
  QUEUE_NAMES.AI_WORKFLOW_RUNS,
  async (job) => {
    const { runId, workflowId, input } = job.data
    logger.info({ jobId: job.id, runId, workflowId }, 'Executing AI workflow run')
    await aiAgentService.executeRun(runId, workflowId, input)
  },
  {
    connection: redisConnection,
    concurrency: 5, // AI calls are expensive; limit concurrency
  },
)

aiWorkflowWorker.on('failed', (job, err) => {
  logger.error({ jobId: job?.id, err }, 'AI workflow job failed')
})

// ─── Voice Events Worker ───────────────────────────────────────────────────────

export const voiceEventWorker = new Worker<VoiceEventJob>(
  QUEUE_NAMES.VOICE_EVENTS,
  async (job) => {
    const { callId, eventType, payload } = job.data
    const log = logger.child({ jobId: job.id, callId, eventType })
    log.info('Processing voice event')

    const { db } = await import('../lib/db.js')

    if (eventType === 'initiate') {
      // Dispatch to voice provider
      const externalId = `CALL_${Date.now()}_${callId.slice(0, 8)}`
      await new Promise((r) => setTimeout(r, 50)) // Simulate

      await db.voiceCall.update({
        where: { id: callId },
        data: { status: 'RINGING', externalId },
      })
      log.info({ externalId }, 'Call dispatched to provider')
    }
  },
  { connection: redisConnection, concurrency: 10 },
)

voiceEventWorker.on('failed', (job, err) => {
  logger.error({ jobId: job?.id, err }, 'Voice event job failed')
})

// ─── Graceful Shutdown ─────────────────────────────────────────────────────────

export async function closeWorkers() {
  await Promise.all([
    outboundMessageWorker.close(),
    webhookEventWorker.close(),
    aiWorkflowWorker.close(),
    voiceEventWorker.close(),
  ])
  logger.info('All workers closed')
}
