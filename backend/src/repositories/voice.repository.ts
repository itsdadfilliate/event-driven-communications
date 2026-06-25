import { db } from '../lib/db.js'
import type { PaginationQuery, PaginatedResult, VoiceCallDto } from '../types/index.js'
import type { Prisma } from '@prisma/client'

function toDto(c: Prisma.VoiceCallGetPayload<object>): VoiceCallDto {
  return {
    id: c.id,
    externalId: c.externalId,
    direction: c.direction,
    from: c.from,
    to: c.to,
    status: c.status as VoiceCallDto['status'],
    duration: c.duration,
    recordingUrl: c.recordingUrl,
    transcription: c.transcription,
    metadata: c.metadata as Record<string, unknown> | null,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    answeredAt: c.answeredAt?.toISOString() ?? null,
    endedAt: c.endedAt?.toISOString() ?? null,
  }
}

export const voiceRepository = {
  async create(data: {
    direction: 'INBOUND' | 'OUTBOUND'
    from: string
    to: string
    idempotencyKey?: string
    metadata?: Record<string, unknown>
  }): Promise<VoiceCallDto> {
    const call = await db.voiceCall.create({
      data: {
        direction: data.direction,
        from: data.from,
        to: data.to,
        idempotencyKey: data.idempotencyKey,
        metadata: data.metadata as Prisma.InputJsonValue,
      },
    })
    return toDto(call)
  },

  async findById(id: string): Promise<VoiceCallDto | null> {
    const call = await db.voiceCall.findUnique({ where: { id } })
    return call ? toDto(call) : null
  },

  async updateStatus(
    id: string,
    status: string,
    extra?: {
      externalId?: string
      duration?: number
      recordingUrl?: string
      transcription?: string
      answeredAt?: Date
      endedAt?: Date
    },
  ): Promise<VoiceCallDto> {
    const call = await db.voiceCall.update({
      where: { id },
      data: { status: status as never, ...extra },
    })
    return toDto(call)
  },

  async findMany(
    filter: { status?: string; direction?: string },
    pagination: PaginationQuery,
  ): Promise<PaginatedResult<VoiceCallDto>> {
    const where: Prisma.VoiceCallWhereInput = {
      ...(filter.status && { status: filter.status as never }),
      ...(filter.direction && { direction: filter.direction as never }),
    }

    const skip = (pagination.page - 1) * pagination.limit

    const [data, total] = await Promise.all([
      db.voiceCall.findMany({ where, skip, take: pagination.limit, orderBy: { createdAt: 'desc' } }),
      db.voiceCall.count({ where }),
    ])

    const totalPages = Math.ceil(total / pagination.limit)
    return {
      data: data.map(toDto),
      meta: {
        total,
        page: pagination.page,
        limit: pagination.limit,
        totalPages,
        hasNextPage: pagination.page < totalPages,
        hasPrevPage: pagination.page > 1,
      },
    }
  },

  async getStats() {
    const since24h = new Date(Date.now() - 86_400_000)

    const [total, byStatus, last24h] = await Promise.all([
      db.voiceCall.count(),
      db.voiceCall.groupBy({ by: ['status'], _count: true }),
      db.voiceCall.count({ where: { createdAt: { gte: since24h } } }),
    ])

    return {
      total,
      byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count])),
      last24h,
    }
  },
}
