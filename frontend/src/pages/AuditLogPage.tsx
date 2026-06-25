import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList } from 'lucide-react'
import { auditApi } from '@/lib/api'
import {
  Card,
  Spinner,
  Table,
  Th,
  Td,
  Badge,
  Pagination,
  EmptyState,
} from '@/components/ui'
import { PageHeader } from '@/components/layout/PageHeader'
import type { PaginatedResult, AuditLogDto } from '@/types'
import { format } from 'date-fns'

const RESOURCE_TYPE_COLORS: Record<string, 'info' | 'success' | 'warning' | 'purple' | 'default'> = {
  Message: 'info',
  VoiceCall: 'success',
  AIWorkflow: 'purple',
  WorkflowRun: 'warning',
}

export function AuditLogPage() {
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<{ action?: string; resourceType?: string }>({})

  const { data, isLoading } = useQuery<PaginatedResult<AuditLogDto>>({
    queryKey: ['audit', { page, ...filter }],
    queryFn: () => auditApi.list({ page, limit: 25, ...filter }),
    refetchInterval: 10_000,
  })

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Audit Log"
        description="Immutable record of all platform actions"
      />

      <div className="px-8 py-6 space-y-4">
        {/* Filters */}
        <div className="flex gap-3">
          <input
            type="text"
            placeholder="Filter by action…"
            value={filter.action ?? ''}
            onChange={(e) => {
              setPage(1)
              setFilter({ ...filter, action: e.target.value || undefined })
            }}
            className="bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-blue-500 w-56"
          />
          <select
            value={filter.resourceType ?? ''}
            onChange={(e) => {
              setPage(1)
              setFilter({ ...filter, resourceType: e.target.value || undefined })
            }}
            className="bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
          >
            <option value="">All resources</option>
            <option value="Message">Message</option>
            <option value="VoiceCall">Voice Call</option>
            <option value="AIWorkflow">AI Workflow</option>
            <option value="WorkflowRun">Workflow Run</option>
          </select>
        </div>

        <Card>
          {isLoading ? (
            <div className="flex justify-center py-16"><Spinner /></div>
          ) : data?.data.length === 0 ? (
            <EmptyState
              title="No audit logs"
              description="Actions will appear here as they happen"
              icon={<ClipboardList className="w-12 h-12" />}
            />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Timestamp</Th>
                    <Th>Action</Th>
                    <Th>Actor</Th>
                    <Th>Resource</Th>
                    <Th>Resource ID</Th>
                    <Th>Metadata</Th>
                  </tr>
                </thead>
                <tbody>
                  {data?.data.map((log) => (
                    <tr key={log.id} className="hover:bg-gray-800/30 transition-colors">
                      <Td>
                        <span className="font-mono text-xs text-gray-500 tabular-nums whitespace-nowrap">
                          {format(new Date(log.createdAt), 'MMM d HH:mm:ss')}
                        </span>
                      </Td>
                      <Td>
                        <span className="font-mono text-xs text-blue-400">{log.action}</span>
                      </Td>
                      <Td>
                        <span className="text-xs text-gray-400">{log.actor ?? '—'}</span>
                      </Td>
                      <Td>
                        <Badge variant={RESOURCE_TYPE_COLORS[log.resourceType] ?? 'default'}>
                          {log.resourceType}
                        </Badge>
                      </Td>
                      <Td>
                        <span className="font-mono text-xs text-gray-600">
                          {log.resourceId ? `${log.resourceId.slice(0, 12)}…` : '—'}
                        </span>
                      </Td>
                      <Td>
                        {log.metadata ? (
                          <span className="font-mono text-xs text-gray-600 truncate max-w-[200px] block">
                            {JSON.stringify(log.metadata)}
                          </span>
                        ) : (
                          <span className="text-gray-700">—</span>
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              {data && (
                <Pagination
                  page={data.meta.page}
                  totalPages={data.meta.totalPages}
                  onPageChange={setPage}
                />
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
