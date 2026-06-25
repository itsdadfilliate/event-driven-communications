import type { FastifyRequest, FastifyReply } from 'fastify'
import { nanoid } from 'nanoid'

// ─── Request ID ────────────────────────────────────────────────────────────────

export function requestIdHook(request: FastifyRequest, _reply: FastifyReply, done: () => void) {
  const existingId = request.headers['x-request-id'] as string | undefined
  ;(request as FastifyRequest & { requestId: string }).requestId =
    existingId ?? nanoid(12)
  done()
}

// ─── Auth ──────────────────────────────────────────────────────────────────────

/**
 * JWT verification hook. Attach to any route that requires authentication.
 * The Fastify JWT plugin exposes request.jwtVerify() after @fastify/jwt is registered.
 */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify()
  } catch {
    reply.code(401).send({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Missing or invalid authentication token',
      },
    })
  }
}

// ─── Error Handler ─────────────────────────────────────────────────────────────

export function errorHandler(
  error: Error & { statusCode?: number; code?: string; validation?: unknown[] },
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const requestId = (request as FastifyRequest & { requestId?: string }).requestId ?? ''
  const log = request.log ?? console

  if (error.validation) {
    // Fastify schema validation error
    reply.code(400).send({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: error.validation,
      },
      requestId,
    })
    return
  }

  const statusCode = error.statusCode ?? 500

  if (statusCode >= 500) {
    log.error({ err: error, requestId }, 'Unhandled server error')
  } else {
    log.warn({ err: error, requestId }, 'Request error')
  }

  reply.code(statusCode).send({
    success: false,
    error: {
      code: error.code ?? 'INTERNAL_SERVER_ERROR',
      message: statusCode >= 500 ? 'An unexpected error occurred' : error.message,
    },
    requestId,
  })
}

// ─── App Error ─────────────────────────────────────────────────────────────────

export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly code: string = 'BAD_REQUEST',
    public readonly details?: unknown,
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super(
      id ? `${resource} with id '${id}' not found` : `${resource} not found`,
      404,
      'NOT_FOUND',
    )
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409, 'CONFLICT')
  }
}
