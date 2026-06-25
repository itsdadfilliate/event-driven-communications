import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { messagingService } from '../services/messaging.service.js'
import { requireAuth } from '../middleware/errors.js'
import {
  idempotencyPreHandler,
  cacheIdempotentResponse,
} from '../middleware/idempotency.js'

const sendMessageSchema = z.object({
  to: z.string().min(1),
  from: z.string().min(1),
  body: z.string().optional(),
  mediaUrls: z.array(z.string().url()).optional(),
  channel: z.enum(['SMS', 'RCS', 'WHATSAPP']).default('SMS'),
  metadata: z.record(z.unknown()).optional(),
})

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  channel: z.enum(['SMS', 'RCS', 'VOICE', 'WHATSAPP']).optional(),
  status: z.enum(['QUEUED', 'SENDING', 'SENT', 'DELIVERED', 'FAILED', 'UNDELIVERED', 'RECEIVED']).optional(),
  direction: z.enum(['INBOUND', 'OUTBOUND']).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
})

export const messagesRouter: FastifyPluginAsync = async (fastify) => {
  // GET /messages
  fastify.get('/', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const query = listQuerySchema.parse(request.query)
      const result = await messagingService.list(
        {
          channel: query.channel,
          status: query.status,
          direction: query.direction,
          from: query.from,
          to: query.to,
          startDate: query.startDate ? new Date(query.startDate) : undefined,
          endDate: query.endDate ? new Date(query.endDate) : undefined,
        },
        { page: query.page, limit: query.limit },
      )
      return reply.send({ success: true, ...result, requestId: (request as any).requestId })
    },
  })

  // GET /messages/stats
  fastify.get('/stats', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const stats = await messagingService.getStats()
      return reply.send({ success: true, data: stats, requestId: (request as any).requestId })
    },
  })

  // GET /messages/:id
  fastify.get('/:id', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const { id } = request.params as { id: string }
      const message = await messagingService.findById(id)
      return reply.send({ success: true, data: message, requestId: (request as any).requestId })
    },
  })

  // POST /messages
  fastify.post('/', {
    preHandler: [requireAuth, idempotencyPreHandler],
    handler: async (request, reply) => {
      const body = sendMessageSchema.parse(request.body)
      const idempotencyKey = request.headers['idempotency-key'] as string | undefined
      const actor = (request as any).user?.sub

      const message = await messagingService.send(
        { ...body, idempotencyKey },
        actor,
      )

      const response = {
        success: true,
        data: message,
        requestId: (request as any).requestId,
      }

      // Cache for idempotency replay
      if (idempotencyKey) {
        await cacheIdempotentResponse(idempotencyKey, 201, response)
      }

      return reply.code(201).send(response)
    },
  })
}
