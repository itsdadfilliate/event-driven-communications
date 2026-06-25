export type MessageStatus =
  | 'QUEUED'
  | 'SENDING'
  | 'SENT'
  | 'DELIVERED'
  | 'FAILED'
  | 'UNDELIVERED'
  | 'RECEIVED'

export type CallStatus =
  | 'INITIATED'
  | 'RINGING'
  | 'ANSWERED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'BUSY'
  | 'FAILED'
  | 'NO_ANSWER'
  | 'CANCELED'

export type WorkflowType =
  | 'SMS_TRIAGE'
  | 'VOICE_TRANSCRIPTION'
  | 'LEAD_QUALIFICATION'
  | 'SUPPORT_ROUTING'
  | 'CUSTOM'

export type WorkflowStatus = 'IDLE' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED'
export type RunStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'TIMED_OUT'

export interface MessageDto {
  id: string
  externalId?: string | null
  direction: 'INBOUND' | 'OUTBOUND'
  channel: 'SMS' | 'RCS' | 'VOICE' | 'WHATSAPP'
  from: string
  to: string
  body?: string | null
  mediaUrls: string[]
  status: MessageStatus
  errorCode?: string | null
  errorMessage?: string | null
  metadata?: Record<string, unknown> | null
  createdAt: string
  updatedAt: string
  sentAt?: string | null
  deliveredAt?: string | null
}

export interface VoiceCallDto {
  id: string
  externalId?: string | null
  direction: 'INBOUND' | 'OUTBOUND'
  from: string
  to: string
  status: CallStatus
  duration?: number | null
  recordingUrl?: string | null
  transcription?: string | null
  metadata?: Record<string, unknown> | null
  createdAt: string
  updatedAt: string
  answeredAt?: string | null
  endedAt?: string | null
}

export interface AIWorkflowDto {
  id: string
  name: string
  description?: string | null
  type: WorkflowType
  status: WorkflowStatus
  config: Record<string, unknown>
  metadata?: Record<string, unknown> | null
  createdAt: string
  updatedAt: string
  _count?: { runs: number }
}

export interface WorkflowRunDto {
  id: string
  workflowId: string
  status: RunStatus
  input?: Record<string, unknown> | null
  output?: Record<string, unknown> | null
  steps?: WorkflowStep[] | null
  errorMessage?: string | null
  startedAt?: string | null
  completedAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface WorkflowStep {
  name: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  input?: unknown
  output?: unknown
  durationMs?: number
  error?: string
}

export interface AuditLogDto {
  id: string
  action: string
  actor?: string | null
  resourceType: string
  resourceId?: string | null
  changes?: Record<string, unknown> | null
  metadata?: Record<string, unknown> | null
  ip?: string | null
  userAgent?: string | null
  createdAt: string
}

export interface PaginatedResult<T> {
  data: T[]
  meta: {
    total: number
    page: number
    limit: number
    totalPages: number
    hasNextPage: boolean
    hasPrevPage: boolean
  }
}

export interface MessageStats {
  total: number
  byStatus: Record<string, number>
  byChannel: Record<string, number>
  last24h: number
}

export interface VoiceStats {
  total: number
  byStatus: Record<string, number>
  last24h: number
}

export interface AIStats {
  totalWorkflows: number
  totalRuns: number
  runsByStatus: Record<string, number>
}
