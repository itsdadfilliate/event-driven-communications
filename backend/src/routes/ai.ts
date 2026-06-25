import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { aiAgentService } from '../services/ai-agent.service.js'
import { requireAuth } from '../middleware/errors.js'

const createWorkflowSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  type: z.enum(['SMS_TRIAGE', 'VOICE_TRANSCRIPTION', 'LEAD_QUALIFICATION', 'SUPPORT_ROUTING', 'CUSTOM']),
  config: z.record(z.unknown()).default({}),
  metadata: z.record(z.unknown()).optional(),
})

const triggerRunSchema = z.object({
  input: z.record(z.unknown()).default({}),
})

const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export const aiRouter: FastifyPluginAsync = async (fastify) => {
  // GET /ai/workflows
  fastify.get('/workflows', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const query = paginationSchema.parse(request.query)
      const result = await aiAgentService.listWorkflows({ page: query.page, limit: query.limit })
      return reply.send({ success: true, ...result, requestId: (request as any).requestId })
    },
  })

  // GET /ai/workflows/stats
  fastify.get('/workflows/stats', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const stats = await aiAgentService.getStats()
      return reply.send({ success: true, data: stats, requestId: (request as any).requestId })
    },
  })

  // POST /ai/workflows
  fastify.post('/workflows', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const body = createWorkflowSchema.parse(request.body)
      const actor = (request as any).user?.sub
      const workflow = await aiAgentService.createWorkflow(body, actor)
      return reply.code(201).send({ success: true, data: workflow, requestId: (request as any).requestId })
    },
  })

  // GET /ai/workflows/:id
  fastify.get('/workflows/:id', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const { id } = request.params as { id: string }
      const workflow = await aiAgentService.findWorkflowById(id)
      return reply.send({ success: true, data: workflow, requestId: (request as any).requestId })
    },
  })

  // POST /ai/workflows/:id/activate
  fastify.post('/workflows/:id/activate', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const { id } = request.params as { id: string }
      const actor = (request as any).user?.sub
      const workflow = await aiAgentService.activateWorkflow(id, actor)
      return reply.send({ success: true, data: workflow, requestId: (request as any).requestId })
    },
  })

  // POST /ai/workflows/:id/runs
  fastify.post('/workflows/:id/runs', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const { id } = request.params as { id: string }
      const body = triggerRunSchema.parse(request.body)
      const actor = (request as any).user?.sub
      const run = await aiAgentService.triggerRun(id, body.input, actor)
      return reply.code(202).send({ success: true, data: run, requestId: (request as any).requestId })
    },
  })

  // GET /ai/workflows/:id/runs
  fastify.get('/workflows/:id/runs', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const { id } = request.params as { id: string }
      const query = paginationSchema.parse(request.query)
      const result = await aiAgentService.listRuns(id, { page: query.page, limit: query.limit })
      return reply.send({ success: true, ...result, requestId: (request as any).requestId })
    },
  })
}
