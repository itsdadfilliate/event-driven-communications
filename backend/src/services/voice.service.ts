import { voiceRepository } from '../repositories/voice.repository.js'
import { voiceEventQueue } from '../lib/queue.js'
import { auditService } from './audit.service.js'
import { NotFoundError } from '../middleware/errors.js'
import { logger } from '../lib/logger.js'
import type { InitiateCallPayload, VoiceCallDto, PaginationQuery } from '../types/index.js'

export const voiceService = {
  async initiateCall(payload: InitiateCallPayload, actor?: string): Promise<VoiceCallDto> {
    const call = await voiceRepository.create({
      direction: 'OUTBOUND',
      from: payload.from,
      to: payload.to,
      idempotencyKey: payload.idempotencyKey,
      metadata: payload.metadata,
    })

    // Queue for async dispatch to voice provider
    await voiceEventQueue.add(
      'initiate-call',
      {
        callId: call.id,
        eventType: 'initiate',
        payload: {
          to: payload.to,
          from: payload.from,
          callbackUrl: payload.callbackUrl,
          record: payload.record ?? false,
        },
      },
      { jobId: payload.idempotencyKey ?? call.id },
    )

    auditService.log({
      action: 'VOICE_CALL_INITIATED',
      actor,
      resourceType: 'VoiceCall',
      resourceId: call.id,
      metadata: { to: call.to, from: call.from },
      voiceCallId: call.id,
    })

    logger.info({ callId: call.id }, 'Voice call queued')
    return call
  },

  async findById(id: string): Promise<VoiceCallDto> {
    const call = await voiceRepository.findById(id)
    if (!call) throw new NotFoundError('VoiceCall', id)
    return call
  },

  async list(
    filter: { status?: string; direction?: string },
    pagination: PaginationQuery,
  ) {
    return voiceRepository.findMany(filter, pagination)
  },

  async getStats() {
    return voiceRepository.getStats()
  },

  async handleCallEvent(data: {
    externalId: string
    eventType: string
    status: string
    duration?: number
    recordingUrl?: string
    transcription?: string
    answeredAt?: Date
    endedAt?: Date
  }): Promise<void> {
    // Find call by externalId
    const { db } = await import('../lib/db.js')
    const existing = await db.voiceCall.findUnique({ where: { externalId: data.externalId } })

    if (!existing) {
      logger.warn({ externalId: data.externalId }, 'Voice event for unknown call')
      return
    }

    await voiceRepository.updateStatus(existing.id, data.status, {
      duration: data.duration,
      recordingUrl: data.recordingUrl,
      transcription: data.transcription,
      answeredAt: data.answeredAt,
      endedAt: data.endedAt,
    })

    auditService.log({
      action: `VOICE_CALL_${data.eventType.toUpperCase()}`,
      actor: 'system/webhook',
      resourceType: 'VoiceCall',
      resourceId: existing.id,
      changes: { status: data.status, eventType: data.eventType },
      voiceCallId: existing.id,
    })
  },
}
