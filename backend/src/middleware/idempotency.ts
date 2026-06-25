import type { FastifyRequest, FastifyReply } from 'fastify'
import { redis } from '../lib/queue.js'
import { config } from '../config/index.js'
import { logger } from '../lib/logger.js'

const IDEMPOTENCY_PREFIX = 'idempotency:'

/**
 * Idempotency middleware for POST/PATCH endpoints.
 *
 * If a request carries an `Idempotency-Key` header and we've already
 * processed a request with that key, we replay the cached response verbatim.
 * Otherwise we process normally and cache the result.
 *
 * Keys expire after IDEMPOTENCY_TTL_SECONDS (default 24h).
 */
export async function idempotencyPreHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const key = request.headers['idempotency-key'] as string | undefined
  if (!key) return // not idempotent — proceed normally

  const cacheKey = `${IDEMPOTENCY_PREFIX}${key}`

  try {
    const cached = await redis.get(cacheKey)
    if (cached) {
      const { statusCode, body } = JSON.parse(cached) as {
        statusCode: number
        body: unknown
      }
      logger.info({ idempotencyKey: key }, 'Replaying idempotent response')
      reply.header('X-Idempotency-Replayed', 'true')
      reply.code(statusCode).send(body)
      return
    }
  } catch (err) {
    // Cache miss or Redis error — proceed, but log
    logger.warn({ err, idempotencyKey: key }, 'Idempotency cache read failed; proceeding')
  }
}

export async function cacheIdempotentResponse(
  key: string,
  statusCode: number,
  body: unknown,
) {
  const cacheKey = `${IDEMPOTENCY_PREFIX}${key}`
  try {
    await redis.set(
      cacheKey,
      JSON.stringify({ statusCode, body }),
      'EX',
      config.IDEMPOTENCY_TTL_SECONDS,
    )
  } catch (err) {
    logger.warn({ err, idempotencyKey: key }, 'Failed to cache idempotent response')
  }
}
