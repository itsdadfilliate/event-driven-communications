import { messageRepository } from '../repositories/message.repository.js'
import { outboundMessageQueue } from '../lib/queue.js'
import { auditService } from './audit.service.js'
import { AppError, NotFoundError } from '../middleware/errors.js'
import { logger } from '../lib/logger.js'
import type { SendMessagePayload, MessageDto } from '../types/index.js'
import type { PaginationQuery } from '../types/index.js'

export const messagingService = {
  /**
   * Send a message. Idempotency is enforced at both DB and queue level.
   * The actual dispatch happens in the outbound-messages worker.
   */
  async send(payload: SendMessagePayload, actor?: string): Promise<MessageDto> {
    // Idempotency check — if we've already queued this exact message, return existing
    if (payload.idempotencyKey) {
      const existing = await messageRepository.findByIdempotencyKey(payload.idempotencyKey)
      if (existing) {
        logger.info({ idempotencyKey: payload.idempotencyKey }, 'Duplicate message send; returning existing')
        return existing
      }
    }

    const message = await messageRepository.create({
      direction: 'OUTBOUND',
      channel: payload.channel,
      from: payload.from,
      to: payload.to,
      body: payload.body,
      mediaUrls: payload.mediaUrls,
      idempotencyKey: payload.idempotencyKey,
      metadata: payload.metadata,
    })

    // Enqueue for async dispatch
    await outboundMessageQueue.add(
      'send-message',
      {
        messageId: message.id,
        to: message.to,
        from: message.from,
        body: message.body ?? undefined,
        mediaUrls: message.mediaUrls,
        channel: message.channel,
        idempotencyKey: payload.idempotencyKey,
      },
      {
        jobId: payload.idempotencyKey ?? message.id, // BullMQ deduplicates by jobId
      },
    )

    auditService.log({
      action: 'MESSAGE_SEND_QUEUED',
      actor,
      resourceType: 'Message',
      resourceId: message.id,
      metadata: { channel: message.channel, to: message.to },
      messageId: message.id,
    })

    logger.info({ messageId: message.id, channel: message.channel }, 'Message queued for sending')
    return message
  },

  async findById(id: string): Promise<MessageDto> {
    const message = await messageRepository.findById(id)
    if (!message) throw new NotFoundError('Message', id)
    return message
  },

  async list(
    filter: Parameters<typeof messageRepository.findMany>[0],
    pagination: PaginationQuery,
  ) {
    return messageRepository.findMany(filter, pagination)
  },

  async getStats() {
    return messageRepository.getStats()
  },

  /**
   * Called by the webhook handler when a provider status callback arrives.
   * Safe to call multiple times with the same externalId (idempotent).
   */
  async handleStatusUpdate(data: {
    externalId: string
    status: string
    errorCode?: string
    errorMessage?: string
    deliveredAt?: Date
  }): Promise<void> {
    const message = await db_findByExternalId(data.externalId)
    if (!message) {
      logger.warn({ externalId: data.externalId }, 'Status update for unknown message')
      return
    }

    await messageRepository.updateStatus(message.id, data.status, {
      errorCode: data.errorCode,
      errorMessage: data.errorMessage,
      deliveredAt: data.deliveredAt,
    })

    auditService.log({
      action: 'MESSAGE_STATUS_UPDATED',
      actor: 'system/webhook',
      resourceType: 'Message',
      resourceId: message.id,
      changes: { status: data.status },
      messageId: message.id,
    })
  },
}

// ─── Internal helper (avoids exposing raw Prisma to service layer) ─────────────
import { db } from '../lib/db.js'

async function db_findByExternalId(externalId: string): Promise<MessageDto | null> {
  const m = await db.message.findUnique({ where: { externalId } })
  if (!m) return null
  return {
    id: m.id,
    externalId: m.externalId,
    direction: m.direction,
    channel: m.channel,
    from: m.from,
    to: m.to,
    body: m.body,
    mediaUrls: m.mediaUrls,
    status: m.status as MessageDto['status'],
    errorCode: m.errorCode,
    errorMessage: m.errorMessage,
    metadata: m.metadata as Record<string, unknown> | null,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
    sentAt: m.sentAt?.toISOString() ?? null,
    deliveredAt: m.deliveredAt?.toISOString() ?? null,
  }
}
