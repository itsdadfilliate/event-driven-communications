import Fastify from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import jwt from '@fastify/jwt'
import rateLimit from '@fastify/rate-limit'
import swagger from '@fastify/swagger'
import swaggerUi from '@fastify/swagger-ui'

import { config } from './config/index.js'
import { logger } from './lib/logger.js'
import { connectDb, disconnectDb } from './lib/db.js'
import { closeQueues } from './lib/queue.js'
import { apiRoutes } from './routes/index.js'
import { errorHandler } from './middleware/errors.js'

// Workers are imported to register BullMQ listeners
import './workers/index.js'

const app = Fastify({
  logger: {
    level: config.LOG_LEVEL,
    ...(config.NODE_ENV !== 'production' && {
      transport: {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'HH:MM:ss.l', ignore: 'pid,hostname' },
      },
    }),
  },
  requestIdHeader: 'x-request-id',
  genReqId: () => crypto.randomUUID(),
  trustProxy: true, // Required behind AWS ALB / CloudFront
})

// ─── Plugins ───────────────────────────────────────────────────────────────────

await app.register(helmet, {
  contentSecurityPolicy: false, // Handled by CDN
})

await app.register(cors, {
  origin: config.CORS_ORIGIN.split(',').map((o) => o.trim()),
  credentials: true,
})

await app.register(rateLimit, {
  max: config.RATE_LIMIT_MAX,
  timeWindow: config.RATE_LIMIT_WINDOW_MS,
  errorResponseBuilder: (_request, context) => ({
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: `Too many requests. Retry after ${context.after}`,
    },
  }),
})

await app.register(jwt, {
  secret: config.JWT_SECRET,
  sign: { expiresIn: config.JWT_EXPIRES_IN },
})

await app.register(swagger, {
  openapi: {
    info: {
      title: 'CPaaS Platform API',
      description: 'Telecom AI-first Communications Platform as a Service',
      version: '1.0.0',
    },
    servers: [{ url: `http://localhost:${config.PORT}` }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
    security: [{ bearerAuth: [] }],
  },
})

await app.register(swaggerUi, {
  routePrefix: '/docs',
  uiConfig: { docExpansion: 'list' },
})

// ─── Routes ────────────────────────────────────────────────────────────────────

app.setErrorHandler(errorHandler)
await app.register(apiRoutes)

// ─── Lifecycle ─────────────────────────────────────────────────────────────────

async function start() {
  try {
    await connectDb()

    await app.listen({ port: config.PORT, host: config.HOST })
    logger.info(`🚀 CPaaS API listening on ${config.HOST}:${config.PORT}`)
    logger.info(`📖 Swagger docs at http://localhost:${config.PORT}/docs`)
  } catch (err) {
    logger.fatal({ err }, 'Failed to start server')
    process.exit(1)
  }
}

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutdown signal received')
  try {
    await app.close()
    await closeQueues()
    await disconnectDb()
    logger.info('Graceful shutdown complete')
    process.exit(0)
  } catch (err) {
    logger.error({ err }, 'Error during shutdown')
    process.exit(1)
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))

start()

export { app }
