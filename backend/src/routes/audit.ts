import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { auditService } from '../services/audit.service.js'
import { requireAuth } from '../middleware/errors.js'

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().optional(),
  actor: z.string().optional(),
  resourceType: z.string().optional(),
  resourceId: z.string().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
})

export const auditRouter: FastifyPluginAsync = async (fastify) => {
  // GET /audit
  fastify.get('/', {
    preHandler: [requireAuth],
    handler: async (request, reply) => {
      const query = listQuerySchema.parse(request.query)
      const result = await auditService.query(
        {
          action: query.action,
          actor: query.actor,
          resourceType: query.resourceType,
          resourceId: query.resourceId,
          startDate: query.startDate ? new Date(query.startDate) : undefined,
          endDate: query.endDate ? new Date(query.endDate) : undefined,
        },
        { page: query.page, limit: query.limit },
      )
      return reply.send({ success: true, ...result, requestId: (request as any).requestId })
    },
  })
}
