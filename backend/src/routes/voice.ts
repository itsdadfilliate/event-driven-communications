import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { voiceService } from '../services/voice.service.js'
import { requireAuth } from '../middleware/errors.js'
import { idempotencyPreHandler, cacheIdempotentResponse } from '../middleware/idempotency.js'

const initiateCallSchema = z.object({
  to: z.string().min(1),
  from: z.string().min(1),
  callbackUrl: z.string().url().optional(),
  record: z.boolean().default(false),
  metadata: z.record(z.unknown()).optional(),
})

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().optional(),
  direction: z.enum(['INBOUND', 'OUTBOUND']).optional(),
})

export const voiceRouter: FastifyPluginAsync = async (fastify) => {
  // GET /voice
  fastify.get('/', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const query = listQuerySchema.parse(request.query)
      const result = await voiceService.list(
        { status: query.status, direction: query.direction },
        { page: query.page, limit: query.limit },
      )
      return reply.send({ success: true, ...result, requestId: (request as any).requestId })
    },
  })

  // GET /voice/stats
  fastify.get('/stats', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const stats = await voiceService.getStats()
      return reply.send({ success: true, data: stats, requestId: (request as any).requestId })
    },
  })

  // GET /voice/:id
  fastify.get('/:id', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const { id } = request.params as { id: string }
      const call = await voiceService.findById(id)
      return reply.send({ success: true, data: call, requestId: (request as any).requestId })
    },
  })

  // POST /voice/calls
  fastify.post('/calls', {
    preHandler: [requireAuth, idempotencyPreHandler],
    handler: async (request, reply) => {
      const body = initiateCallSchema.parse(request.body)
      const idempotencyKey = request.headers['idempotency-key'] as string | undefined
      const actor = (request as any).user?.sub

      const call = await voiceService.initiateCall({ ...body, idempotencyKey }, actor)

      const response = { success: true, data: call, requestId: (request as any).requestId }
      if (idempotencyKey) await cacheIdempotentResponse(idempotencyKey, 201, response)

      return reply.code(201).send(response)
    },
  })
}
