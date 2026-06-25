import { Queue, Worker, QueueEvents, type ConnectionOptions } from 'bullmq'
import IORedis from 'ioredis'
import { config } from '../config/index.js'
import { logger } from './logger.js'

// Shared Redis connection for BullMQ
export const redisConnection: ConnectionOptions = {
  host: new URL(config.REDIS_URL).hostname,
  port: parseInt(new URL(config.REDIS_URL).port || '6379'),
  password: new URL(config.REDIS_URL).password || undefined,
  maxRetriesPerRequest: null, // Required by BullMQ
}

// General-purpose ioredis client (for idempotency cache, etc.)
export const redis = new IORedis(config.REDIS_URL, {
  maxRetriesPerRequest: 3,
  lazyConnect: true,
})

redis.on('connect', () => logger.info('Redis connected'))
redis.on('error', (err) => logger.error({ err }, 'Redis error'))

// ─── Queue Definitions ─────────────────────────────────────────────────────────

export const QUEUE_NAMES = {
  OUTBOUND_MESSAGES: 'outbound-messages',
  WEBHOOK_EVENTS: 'webhook-events',
  AI_WORKFLOW_RUNS: 'ai-workflow-runs',
  VOICE_EVENTS: 'voice-events',
} as const

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES]

const defaultJobOptions = {
  attempts: 5,
  backoff: {
    type: 'exponential' as const,
    delay: 1_000, // 1s, 2s, 4s, 8s, 16s
  },
  removeOnComplete: { count: 1_000, age: 86_400 }, // keep 1k jobs for 24h
  removeOnFail: { count: 5_000, age: 7 * 86_400 },
}

export const outboundMessageQueue = new Queue(QUEUE_NAMES.OUTBOUND_MESSAGES, {
  connection: redisConnection,
  defaultJobOptions,
})

export const webhookEventQueue = new Queue(QUEUE_NAMES.WEBHOOK_EVENTS, {
  connection: redisConnection,
  defaultJobOptions: { ...defaultJobOptions, attempts: 3 },
})

export const aiWorkflowQueue = new Queue(QUEUE_NAMES.AI_WORKFLOW_RUNS, {
  connection: redisConnection,
  defaultJobOptions: { ...defaultJobOptions, attempts: 2 },
})

export const voiceEventQueue = new Queue(QUEUE_NAMES.VOICE_EVENTS, {
  connection: redisConnection,
  defaultJobOptions,
})

export async function closeQueues() {
  await Promise.all([
    outboundMessageQueue.close(),
    webhookEventQueue.close(),
    aiWorkflowQueue.close(),
    voiceEventQueue.close(),
    redis.quit(),
  ])
}
