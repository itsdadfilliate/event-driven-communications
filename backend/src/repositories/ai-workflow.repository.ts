import { db } from '../lib/db.js'
import type {
  PaginationQuery,
  PaginatedResult,
  AIWorkflowDto,
  WorkflowRunDto,
} from '../types/index.js'
import type { Prisma } from '@prisma/client'

function workflowToDto(w: Prisma.AIWorkflowGetPayload<{ include: { _count: { select: { runs: true } } } }>): AIWorkflowDto {
  return {
    id: w.id,
    name: w.name,
    description: w.description,
    type: w.type as AIWorkflowDto['type'],
    status: w.status as AIWorkflowDto['status'],
    config: w.config as Record<string, unknown>,
    metadata: w.metadata as Record<string, unknown> | null,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
    _count: { runs: w._count.runs },
  }
}

function runToDto(r: Prisma.WorkflowRunGetPayload<object>): WorkflowRunDto {
  return {
    id: r.id,
    workflowId: r.workflowId,
    status: r.status as WorkflowRunDto['status'],
    input: r.input as Record<string, unknown> | null,
    output: r.output as Record<string, unknown> | null,
    steps: r.steps as WorkflowRunDto['steps'],
    errorMessage: r.errorMessage,
    startedAt: r.startedAt?.toISOString() ?? null,
    completedAt: r.completedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }
}

export const aiWorkflowRepository = {
  async createWorkflow(data: {
    name: string
    description?: string
    type: string
    config: Record<string, unknown>
    metadata?: Record<string, unknown>
  }): Promise<AIWorkflowDto> {
    const workflow = await db.aIWorkflow.create({
      data: {
        name: data.name,
        description: data.description,
        type: data.type as never,
        config: data.config as Prisma.InputJsonValue,
        metadata: data.metadata as Prisma.InputJsonValue,
      },
      include: { _count: { select: { runs: true } } },
    })
    return workflowToDto(workflow)
  },

  async findWorkflowById(id: string): Promise<AIWorkflowDto | null> {
    const workflow = await db.aIWorkflow.findUnique({
      where: { id },
      include: { _count: { select: { runs: true } } },
    })
    return workflow ? workflowToDto(workflow) : null
  },

  async listWorkflows(pagination: PaginationQuery): Promise<PaginatedResult<AIWorkflowDto>> {
    const skip = (pagination.page - 1) * pagination.limit
    const [data, total] = await Promise.all([
      db.aIWorkflow.findMany({
        skip,
        take: pagination.limit,
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { runs: true } } },
      }),
      db.aIWorkflow.count(),
    ])

    const totalPages = Math.ceil(total / pagination.limit)
    return {
      data: data.map(workflowToDto),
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

  async updateWorkflowStatus(id: string, status: string): Promise<AIWorkflowDto> {
    const workflow = await db.aIWorkflow.update({
      where: { id },
      data: { status: status as never },
      include: { _count: { select: { runs: true } } },
    })
    return workflowToDto(workflow)
  },

  // ─── Runs ─────────────────────────────────────────────────────────────────

  async createRun(data: {
    workflowId: string
    input?: Record<string, unknown>
  }): Promise<WorkflowRunDto> {
    const run = await db.workflowRun.create({
      data: {
        workflowId: data.workflowId,
        input: data.input as Prisma.InputJsonValue,
      },
    })
    return runToDto(run)
  },

  async updateRun(
    id: string,
    update: {
      status?: string
      output?: Record<string, unknown>
      steps?: unknown
      errorMessage?: string
      startedAt?: Date
      completedAt?: Date
    },
  ): Promise<WorkflowRunDto> {
    const run = await db.workflowRun.update({
      where: { id },
      data: {
        ...(update.status && { status: update.status as never }),
        ...(update.output && { output: update.output as Prisma.InputJsonValue }),
        ...(update.steps && { steps: update.steps as Prisma.InputJsonValue }),
        errorMessage: update.errorMessage,
        startedAt: update.startedAt,
        completedAt: update.completedAt,
      },
    })
    return runToDto(run)
  },

  async listRuns(
    workflowId: string,
    pagination: PaginationQuery,
  ): Promise<PaginatedResult<WorkflowRunDto>> {
    const skip = (pagination.page - 1) * pagination.limit
    const where = { workflowId }

    const [data, total] = await Promise.all([
      db.workflowRun.findMany({
        where,
        skip,
        take: pagination.limit,
        orderBy: { createdAt: 'desc' },
      }),
      db.workflowRun.count({ where }),
    ])

    const totalPages = Math.ceil(total / pagination.limit)
    return {
      data: data.map(runToDto),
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
    const [totalWorkflows, totalRuns, runsByStatus] = await Promise.all([
      db.aIWorkflow.count(),
      db.workflowRun.count(),
      db.workflowRun.groupBy({ by: ['status'], _count: true }),
    ])

    return {
      totalWorkflows,
      totalRuns,
      runsByStatus: Object.fromEntries(runsByStatus.map((r) => [r.status, r._count])),
    }
  },
}
