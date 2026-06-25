import { db } from '../lib/db.js'
import type { PaginationQuery, PaginatedResult, AuditLogDto } from '../types/index.js'
import type { Prisma } from '@prisma/client'

function toDto(a: Prisma.AuditLogGetPayload<object>): AuditLogDto {
  return {
    id: a.id,
    action: a.action,
    actor: a.actor,
    resourceType: a.resourceType,
    resourceId: a.resourceId,
    changes: a.changes as Record<string, unknown> | null,
    metadata: a.metadata as Record<string, unknown> | null,
    ip: a.ip,
    userAgent: a.userAgent,
    createdAt: a.createdAt.toISOString(),
  }
}

export interface CreateAuditLogData {
  action: string
  actor?: string
  resourceType: string
  resourceId?: string
  changes?: Record<string, unknown>
  metadata?: Record<string, unknown>
  ip?: string
  userAgent?: string
  messageId?: string
  voiceCallId?: string
  workflowId?: string
  workflowRunId?: string
}

export const auditRepository = {
  async create(data: CreateAuditLogData): Promise<AuditLogDto> {
    const log = await db.auditLog.create({
      data: {
        action: data.action,
        actor: data.actor ?? 'system',
        resourceType: data.resourceType,
        resourceId: data.resourceId,
        changes: data.changes as Prisma.InputJsonValue,
        metadata: data.metadata as Prisma.InputJsonValue,
        ip: data.ip,
        userAgent: data.userAgent,
        messageId: data.messageId,
        voiceCallId: data.voiceCallId,
        workflowId: data.workflowId,
        workflowRunId: data.workflowRunId,
      },
    })
    return toDto(log)
  },

  async findMany(
    filter: {
      action?: string
      actor?: string
      resourceType?: string
      resourceId?: string
      startDate?: Date
      endDate?: Date
    },
    pagination: PaginationQuery,
  ): Promise<PaginatedResult<AuditLogDto>> {
    const where: Prisma.AuditLogWhereInput = {
      ...(filter.action && { action: { contains: filter.action, mode: 'insensitive' } }),
      ...(filter.actor && { actor: { contains: filter.actor, mode: 'insensitive' } }),
      ...(filter.resourceType && { resourceType: filter.resourceType }),
      ...(filter.resourceId && { resourceId: filter.resourceId }),
      ...((filter.startDate || filter.endDate) && {
        createdAt: {
          ...(filter.startDate && { gte: filter.startDate }),
          ...(filter.endDate && { lte: filter.endDate }),
        },
      }),
    }

    const skip = (pagination.page - 1) * pagination.limit

    const [data, total] = await Promise.all([
      db.auditLog.findMany({
        where,
        skip,
        take: pagination.limit,
        orderBy: { createdAt: 'desc' },
      }),
      db.auditLog.count({ where }),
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
}
