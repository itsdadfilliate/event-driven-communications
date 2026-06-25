import type { FastifyPluginAsync } from 'fastify'
import { ingestWebhookEvent } from '../events/processor.js'
import { logger } from '../lib/logger.js'
import crypto from 'node:crypto'
import { config } from '../config/index.js'

/**
 * Webhook routes — unauthenticated (verified by signature).
 * These are raw ingestion endpoints. Processing is async via BullMQ.
 */
export const webhooksRouter: FastifyPluginAsync = async (fastify) => {
  // POST /webhooks/twilio/messages
  fastify.post('/twilio/messages', {
    handler: async (request, reply) => {
      const signature = request.headers['x-twilio-signature'] as string | undefined
      const payload = request.body as Record<string, unknown>

      if (!verifyTwilioSignature(signature, payload)) {
        logger.warn({ url: request.url }, 'Invalid Twilio webhook signature')
        return reply.code(403).send({ error: 'Invalid signature' })
      }

      const result = await ingestWebhookEvent({
        source: 'twilio',
        eventType: determineTwilioMessageEventType(payload),
        rawPayload: payload,
        signature,
      })

      return reply.code(202).send({
        accepted: true,
        eventId: result.id,
        duplicate: result.duplicate,
      })
    },
  })

  // POST /webhooks/twilio/voice
  fastify.post('/twilio/voice', {
    handler: async (request, reply) => {
      const signature = request.headers['x-twilio-signature'] as string | undefined
      const payload = request.body as Record<string, unknown>

      if (!verifyTwilioSignature(signature, payload)) {
        return reply.code(403).send({ error: 'Invalid signature' })
      }

      const result = await ingestWebhookEvent({
        source: 'twilio',
        eventType: 'call.status',
        rawPayload: payload,
        signature,
      })

      return reply.code(202).send({ accepted: true, eventId: result.id })
    },
  })

  // POST /webhooks/vonage
  fastify.post('/vonage', {
    handler: async (request, reply) => {
      const payload = request.body as Record<string, unknown>

      const result = await ingestWebhookEvent({
        source: 'vonage',
        eventType: 'message-event',
        rawPayload: payload,
      })

      return reply.code(200).send({ accepted: true, eventId: result.id })
    },
  })

  // POST /webhooks/generic  — for testing / custom providers
  fastify.post('/generic/:source/:eventType', {
    handler: async (request, reply) => {
      const { source, eventType } = request.params as { source: string; eventType: string }
      const payload = request.body as Record<string, unknown>

      const result = await ingestWebhookEvent({ source, eventType, rawPayload: payload })

      return reply.code(202).send({ accepted: true, eventId: result.id })
    },
  })
}

// ─── Signature Verification ────────────────────────────────────────────────────

function verifyTwilioSignature(
  signature: string | undefined,
  payload: Record<string, unknown>,
): boolean {
  // In production: implement full Twilio HMAC-SHA1 signature validation
  // https://www.twilio.com/docs/usage/webhooks/webhooks-security
  if (!config.TWILIO_WEBHOOK_SECRET) {
    logger.warn('TWILIO_WEBHOOK_SECRET not set — skipping signature verification')
    return true // Allow in dev
  }
  if (!signature) return false

  // Simplified check — replace with real Twilio library validation
  const expected = crypto
    .createHmac('sha1', config.TWILIO_WEBHOOK_SECRET)
    .update(JSON.stringify(payload))
    .digest('base64')

  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expected),
  )
}

function determineTwilioMessageEventType(payload: Record<string, unknown>): string {
  if (payload['MessageStatus']) return 'message.status'
  if (payload['Body'] && payload['From'] && !payload['CallStatus']) return 'message.inbound'
  return 'message.unknown'
}
