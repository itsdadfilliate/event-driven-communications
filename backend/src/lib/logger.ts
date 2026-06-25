import pino from 'pino'
import { config } from '../config/index.js'

export const logger = pino({
  level: config.LOG_LEVEL,
  ...(config.NODE_ENV !== 'production' && {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'HH:MM:ss.l',
        ignore: 'pid,hostname',
      },
    },
  }),
  base: {
    env: config.NODE_ENV,
    service: 'cpaas-backend',
  },
  redact: {
    paths: ['req.headers.authorization', '*.password', '*.token', '*.authToken'],
    censor: '[REDACTED]',
  },
  serializers: {
    err: pino.stdSerializers.err,
    req: pino.stdSerializers.req,
    res: pino.stdSerializers.res,
  },
})

export type Logger = typeof logger
