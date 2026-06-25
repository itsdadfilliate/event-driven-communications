import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

// ─── Button ───────────────────────────────────────────────────────────────────

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  children: ReactNode
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  children,
  className,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-medium rounded-lg transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed',
        {
          primary: 'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800',
          secondary: 'bg-gray-800 text-gray-100 hover:bg-gray-700 border border-gray-700',
          ghost: 'bg-transparent text-gray-400 hover:bg-gray-800 hover:text-gray-100',
          danger: 'bg-red-600 text-white hover:bg-red-700',
        }[variant],
        {
          sm: 'px-3 py-1.5 text-xs gap-1.5',
          md: 'px-4 py-2 text-sm gap-2',
          lg: 'px-6 py-3 text-base gap-2',
        }[size],
        className,
      )}
    >
      {loading && (
        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
    </button>
  )
}

// ─── Card ─────────────────────────────────────────────────────────────────────

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('bg-gray-900 border border-gray-800 rounded-xl', className)}>
      {children}
    </div>
  )
}

export function CardHeader({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('px-6 py-4 border-b border-gray-800', className)}>{children}</div>
  )
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('px-6 py-4', className)}>{children}</div>
}

// ─── Badge ────────────────────────────────────────────────────────────────────

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'purple'

export function Badge({
  variant = 'default',
  children,
  className,
}: {
  variant?: BadgeVariant
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium',
        {
          default: 'bg-gray-800 text-gray-300',
          success: 'bg-emerald-900/50 text-emerald-400',
          warning: 'bg-amber-900/50 text-amber-400',
          danger: 'bg-red-900/50 text-red-400',
          info: 'bg-blue-900/50 text-blue-400',
          purple: 'bg-purple-900/50 text-purple-400',
        }[variant],
        className,
      )}
    >
      {children}
    </span>
  )
}

// ─── Status Badge ─────────────────────────────────────────────────────────────

const messageStatusMap: Record<string, BadgeVariant> = {
  QUEUED: 'info',
  SENDING: 'info',
  SENT: 'success',
  DELIVERED: 'success',
  RECEIVED: 'success',
  FAILED: 'danger',
  UNDELIVERED: 'danger',
}

const callStatusMap: Record<string, BadgeVariant> = {
  INITIATED: 'info',
  RINGING: 'info',
  ANSWERED: 'success',
  IN_PROGRESS: 'success',
  COMPLETED: 'success',
  BUSY: 'warning',
  FAILED: 'danger',
  NO_ANSWER: 'warning',
  CANCELED: 'default',
}

const runStatusMap: Record<string, BadgeVariant> = {
  PENDING: 'info',
  RUNNING: 'purple',
  COMPLETED: 'success',
  FAILED: 'danger',
  TIMED_OUT: 'warning',
}

const workflowStatusMap: Record<string, BadgeVariant> = {
  IDLE: 'default',
  ACTIVE: 'success',
  PAUSED: 'warning',
  ARCHIVED: 'danger',
}

export function MessageStatusBadge({ status }: { status: string }) {
  return <Badge variant={messageStatusMap[status] ?? 'default'}>{status}</Badge>
}

export function CallStatusBadge({ status }: { status: string }) {
  return <Badge variant={callStatusMap[status] ?? 'default'}>{status}</Badge>
}

export function RunStatusBadge({ status }: { status: string }) {
  return <Badge variant={runStatusMap[status] ?? 'default'}>{status}</Badge>
}

export function WorkflowStatusBadge({ status }: { status: string }) {
  return <Badge variant={workflowStatusMap[status] ?? 'default'}>{status}</Badge>
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

export function StatCard({
  label,
  value,
  icon,
  trend,
  className,
}: {
  label: string
  value: string | number
  icon?: ReactNode
  trend?: { value: number; label: string }
  className?: string
}) {
  return (
    <Card className={cn('p-6', className)}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-gray-500 font-medium">{label}</p>
          <p className="mt-2 text-3xl font-bold text-white tabular-nums">
            {typeof value === 'number' ? value.toLocaleString() : value}
          </p>
          {trend && (
            <p className={cn('mt-1 text-xs', trend.value >= 0 ? 'text-emerald-400' : 'text-red-400')}>
              {trend.value >= 0 ? '↑' : '↓'} {Math.abs(trend.value)}% {trend.label}
            </p>
          )}
        </div>
        {icon && (
          <div className="p-2 bg-gray-800 rounded-lg text-gray-400">{icon}</div>
        )}
      </div>
    </Card>
  )
}

// ─── Empty State ──────────────────────────────────────────────────────────────

export function EmptyState({ title, description, icon }: { title: string; description?: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {icon && <div className="text-gray-700 mb-4">{icon}</div>}
      <p className="text-gray-400 font-medium">{title}</p>
      {description && <p className="mt-1 text-sm text-gray-600">{description}</p>}
    </div>
  )
}

// ─── Spinner ──────────────────────────────────────────────────────────────────

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn('animate-spin h-5 w-5 text-blue-500', className)} viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}

// ─── Table ────────────────────────────────────────────────────────────────────

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full text-sm">{children}</table>
    </div>
  )
}

export function Th({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th
      className={cn(
        'px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-800',
        className,
      )}
    >
      {children}
    </th>
  )
}

export function Td({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <td className={cn('px-4 py-3 text-gray-300 border-b border-gray-800/50', className)}>
      {children}
    </td>
  )
}

// ─── Pagination ───────────────────────────────────────────────────────────────

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number
  totalPages: number
  onPageChange: (page: number) => void
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3">
      <p className="text-sm text-gray-500">
        Page {page} of {totalPages}
      </p>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  )
}
