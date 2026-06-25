import { db } from '../lib/db.js'
import type { PaginationQuery, PaginatedResult, MessageDto } from '../types/index.js'
import type { Prisma } from '@prisma/client'

export interface MessageFilter {
  channel?: string
  status?: string
  direction?: string
  from?: string
  to?: string
  startDate?: Date
  endDate?: Date
}

function toDto(m: Prisma.MessageGetPayload<object>): MessageDto {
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

export const messageRepository = {
  async create(data: {
    direction: 'INBOUND' | 'OUTBOUND'
    channel: 'SMS' | 'RCS' | 'VOICE' | 'WHATSAPP'
    from: string
    to: string
    body?: string
    mediaUrls?: string[]
    idempotencyKey?: string
    metadata?: Record<string, unknown>
  }): Promise<MessageDto> {
    const message = await db.message.create({
      data: {
        direction: data.direction,
        channel: data.channel,
        from: data.from,
        to: data.to,
        body: data.body,
        mediaUrls: data.mediaUrls ?? [],
        idempotencyKey: data.idempotencyKey,
        metadata: data.metadata as Prisma.InputJsonValue,
      },
    })
    return toDto(message)
  },

  async findById(id: string): Promise<MessageDto | null> {
    const message = await db.message.findUnique({ where: { id } })
    return message ? toDto(message) : null
  },

  async findByIdempotencyKey(key: string): Promise<MessageDto | null> {
    const message = await db.message.findUnique({ where: { idempotencyKey: key } })
    return message ? toDto(message) : null
  },

  async updateStatus(
    id: string,
    status: string,
    extra?: {
      externalId?: string
      errorCode?: string
      errorMessage?: string
      sentAt?: Date
      deliveredAt?: Date
    },
  ): Promise<MessageDto> {
    const message = await db.message.update({
      where: { id },
      data: {
        status: status as never,
        ...extra,
      },
    })
    return toDto(message)
  },

  async findMany(
    filter: MessageFilter,
    pagination: PaginationQuery,
  ): Promise<PaginatedResult<MessageDto>> {
    const where: Prisma.MessageWhereInput = {
      ...(filter.channel && { channel: filter.channel as never }),
      ...(filter.status && { status: filter.status as never }),
      ...(filter.direction && { direction: filter.direction as never }),
      ...(filter.from && { from: { contains: filter.from, mode: 'insensitive' } }),
      ...(filter.to && { to: { contains: filter.to, mode: 'insensitive' } }),
      ...((filter.startDate || filter.endDate) && {
        createdAt: {
          ...(filter.startDate && { gte: filter.startDate }),
          ...(filter.endDate && { lte: filter.endDate }),
        },
      }),
    }

    const skip = (pagination.page - 1) * pagination.limit

    const [data, total] = await Promise.all([
      db.message.findMany({
        where,
        skip,
        take: pagination.limit,
        orderBy: { createdAt: 'desc' },
      }),
      db.message.count({ where }),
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

  async getStats(): Promise<{
    total: number
    byStatus: Record<string, number>
    byChannel: Record<string, number>
    last24h: number
  }> {
    const since24h = new Date(Date.now() - 86_400_000)

    const [total, byStatus, byChannel, last24h] = await Promise.all([
      db.message.count(),
      db.message.groupBy({
        by: ['status'],
        _count: true,
      }),
      db.message.groupBy({
        by: ['channel'],
        _count: true,
      }),
      db.message.count({ where: { createdAt: { gte: since24h } } }),
    ])

    return {
      total,
      byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count])),
      byChannel: Object.fromEntries(byChannel.map((r) => [r.channel, r._count])),
      last24h,
    }
  },
}
