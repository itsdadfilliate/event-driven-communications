import { PrismaClient } from '@prisma/client'
import { logger } from './logger.js'

const prismaClientSingleton = () => {
  return new PrismaClient({
    log: [
      { level: 'query', emit: 'event' },
      { level: 'error', emit: 'event' },
      { level: 'warn', emit: 'event' },
    ],
  })
}

declare global {
  // eslint-disable-next-line no-var
  var __prisma: ReturnType<typeof prismaClientSingleton> | undefined
}

export const db = globalThis.__prisma ?? prismaClientSingleton()

if (process.env['NODE_ENV'] !== 'production') {
  globalThis.__prisma = db
}

// Log slow queries in development
db.$on('query', (e) => {
  if (e.duration > 500) {
    logger.warn({ query: e.query, duration: e.duration }, 'Slow query detected')
  }
})

db.$on('error', (e) => {
  logger.error({ message: e.message }, 'Prisma error')
})

export async function connectDb() {
  await db.$connect()
  logger.info('Database connected')
}

export async function disconnectDb() {
  await db.$disconnect()
  logger.info('Database disconnected')
}
