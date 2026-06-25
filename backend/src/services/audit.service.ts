import { auditRepository, type CreateAuditLogData } from '../repositories/audit.repository.js'
import { logger } from '../lib/logger.js'

/**
 * Audit service provides structured, non-blocking audit logging.
 * Log writes are fire-and-forget so they never block the happy path.
 * Errors are logged but not thrown.
 */
export const auditService = {
  log(data: CreateAuditLogData): void {
    // Intentionally fire-and-forget
    auditRepository.create(data).catch((err) => {
      logger.error({ err, action: data.action }, 'Failed to write audit log')
    })
  },

  async query(
    filter: Parameters<typeof auditRepository.findMany>[0],
    pagination: Parameters<typeof auditRepository.findMany>[1],
  ) {
    return auditRepository.findMany(filter, pagination)
  },
}
