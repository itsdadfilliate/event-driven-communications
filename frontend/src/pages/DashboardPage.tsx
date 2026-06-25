import { useQuery } from '@tanstack/react-query'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts'
import { MessageSquare, Phone, Bot, ClipboardList } from 'lucide-react'
import { messagesApi, voiceApi, aiApi, auditApi } from '@/lib/api'
import { StatCard, Card, CardHeader, CardBody, Spinner } from '@/components/ui'
import { PageHeader } from '@/components/layout/PageHeader'
import type { MessageStats, VoiceStats, AIStats, PaginatedResult, AuditLogDto } from '@/types'
import { format } from 'date-fns'

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4']

function useStats() {
  return {
    messages: useQuery<{ success: true; data: MessageStats }>({
      queryKey: ['messages', 'stats'],
      queryFn: () => messagesApi.getStats(),
      refetchInterval: 30_000,
    }),
    voice: useQuery<{ success: true; data: VoiceStats }>({
      queryKey: ['voice', 'stats'],
      queryFn: () => voiceApi.getStats(),
      refetchInterval: 30_000,
    }),
    ai: useQuery<{ success: true; data: AIStats }>({
      queryKey: ['ai', 'stats'],
      queryFn: () => aiApi.getStats(),
      refetchInterval: 30_000,
    }),
    recentAudit: useQuery<PaginatedResult<AuditLogDto>>({
      queryKey: ['audit', { page: 1, limit: 5 }],
      queryFn: () => auditApi.list({ page: 1, limit: 5 }),
      refetchInterval: 15_000,
    }),
  }
}

export function DashboardPage() {
  const { messages, voice, ai, recentAudit } = useStats()

  const msgStats = messages.data?.data
  const voiceStats = voice.data?.data
  const aiStats = ai.data?.data

  // Channel distribution pie data
  const channelData = msgStats
    ? Object.entries(msgStats.byChannel).map(([name, value]) => ({ name, value }))
    : []

  // Status distribution for messages
  const statusData = msgStats
    ? Object.entries(msgStats.byStatus).map(([name, value]) => ({ name, value }))
    : []

  // AI run status
  const aiRunData = aiStats
    ? Object.entries(aiStats.runsByStatus).map(([name, value]) => ({ name, value }))
    : []

  const isLoading = messages.isLoading || voice.isLoading || ai.isLoading

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner className="h-8 w-8" />
      </div>
    )
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Dashboard"
        description="Platform overview — real-time metrics"
      />

      <div className="px-8 py-6 space-y-8">
        {/* Stat cards */}
        <div className="grid grid-cols-4 gap-4">
          <StatCard
            label="Total Messages"
            value={msgStats?.total ?? 0}
            icon={<MessageSquare className="w-5 h-5" />}
            trend={{ value: 12, label: 'vs last week' }}
          />
          <StatCard
            label="Messages (24h)"
            value={msgStats?.last24h ?? 0}
            icon={<MessageSquare className="w-5 h-5" />}
          />
          <StatCard
            label="Total Voice Calls"
            value={voiceStats?.total ?? 0}
            icon={<Phone className="w-5 h-5" />}
          />
          <StatCard
            label="AI Workflow Runs"
            value={aiStats?.totalRuns ?? 0}
            icon={<Bot className="w-5 h-5" />}
          />
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-3 gap-6">
          {/* Message channel distribution */}
          <Card>
            <CardHeader>
              <h3 className="text-sm font-semibold text-white">Messages by Channel</h3>
            </CardHeader>
            <CardBody>
              {channelData.length > 0 ? (
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie
                      data={channelData}
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={70}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {channelData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: '#111827', border: '1px solid #1f2937', borderRadius: 8 }}
                      labelStyle={{ color: '#9ca3af' }}
                      itemStyle={{ color: '#f3f4f6' }}
                    />
                    <Legend
                      formatter={(value) => (
                        <span className="text-xs text-gray-400">{value}</span>
                      )}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart />
              )}
            </CardBody>
          </Card>

          {/* Message status breakdown */}
          <Card>
            <CardHeader>
              <h3 className="text-sm font-semibold text-white">Message Status</h3>
            </CardHeader>
            <CardBody>
              {statusData.length > 0 ? (
                <div className="space-y-2 mt-1">
                  {statusData.map(({ name, value }, i) => (
                    <div key={name} className="flex items-center gap-3">
                      <div
                        className="w-2.5 h-2.5 rounded-full flex-none"
                        style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}
                      />
                      <span className="text-xs text-gray-400 flex-1">{name}</span>
                      <span className="text-xs font-mono text-gray-300 tabular-nums">{value.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyChart />
              )}
            </CardBody>
          </Card>

          {/* AI run status */}
          <Card>
            <CardHeader>
              <h3 className="text-sm font-semibold text-white">AI Workflow Runs</h3>
            </CardHeader>
            <CardBody>
              {aiRunData.length > 0 ? (
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={aiRunData} cx="50%" cy="50%" outerRadius={70} dataKey="value">
                      {aiRunData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: '#111827', border: '1px solid #1f2937', borderRadius: 8 }}
                      itemStyle={{ color: '#f3f4f6' }}
                    />
                    <Legend formatter={(v) => <span className="text-xs text-gray-400">{v}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart />
              )}
            </CardBody>
          </Card>
        </div>

        {/* Recent audit events */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-gray-500" />
                Recent Activity
              </h3>
            </div>
          </CardHeader>
          <CardBody className="p-0">
            {recentAudit.data?.data.length ? (
              <ul className="divide-y divide-gray-800">
                {recentAudit.data.data.map((log) => (
                  <li key={log.id} className="flex items-center gap-4 px-6 py-3">
                    <div className="w-2 h-2 rounded-full bg-blue-500 flex-none" />
                    <span className="text-sm font-mono text-blue-400 min-w-0">{log.action}</span>
                    <span className="text-xs text-gray-500">{log.resourceType}</span>
                    <span className="ml-auto text-xs text-gray-600 tabular-nums whitespace-nowrap">
                      {format(new Date(log.createdAt), 'HH:mm:ss')}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-600 text-center py-8">No recent activity</p>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

function EmptyChart() {
  return (
    <div className="flex items-center justify-center h-40 text-gray-700 text-sm">
      No data yet
    </div>
  )
}
