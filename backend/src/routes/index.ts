import type { FastifyPluginAsync } from 'fastify'
import { messagesRouter } from './messages.js'
import { voiceRouter } from './voice.js'
import { webhooksRouter } from './webhooks.js'
import { aiRouter } from './ai.js'
import { auditRouter } from './audit.js'
import { config } from '../config/index.js'

export const apiRoutes: FastifyPluginAsync = async (fastify) => {
  const prefix = config.API_PREFIX

  // Health / readiness
  fastify.get('/health', async (_request, reply) => {
    return reply.send({ status: 'ok', timestamp: new Date().toISOString() })
  })

  fastify.get('/ready', async (_request, reply) => {
    try {
      // Quick DB ping
      const { db } = await import('../lib/db.js')
      await db.$queryRaw`SELECT 1`
      return reply.send({ status: 'ready', timestamp: new Date().toISOString() })
    } catch {
      return reply.code(503).send({ status: 'not_ready' })
    }
  })

  // Domain routes
  fastify.register(messagesRouter, { prefix: `${prefix}/messages` })
  fastify.register(voiceRouter, { prefix: `${prefix}/voice` })
  fastify.register(webhooksRouter, { prefix: `${prefix}/webhooks` })
  fastify.register(aiRouter, { prefix: `${prefix}/ai` })
  fastify.register(auditRouter, { prefix: `${prefix}/audit` })

  // Auth route — minimal implementation (swap for Cognito / Auth0 in production)
  fastify.post(`${prefix}/auth/token`, async (request, reply) => {
    const { apiKey } = request.body as { apiKey?: string }
    if (!apiKey || apiKey !== process.env['DEMO_API_KEY']) {
      return reply.code(401).send({ error: 'Invalid API key' })
    }
    const token = fastify.jwt.sign({ sub: 'demo-user', role: 'admin' })
    return reply.send({ token })
  })
}
