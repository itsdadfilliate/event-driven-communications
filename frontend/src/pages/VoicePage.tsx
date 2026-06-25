import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Phone, PhoneCall } from 'lucide-react'
import { voiceApi } from '@/lib/api'
import {
  Button,
  Card,
  Spinner,
  Table,
  Th,
  Td,
  CallStatusBadge,
  Badge,
  Pagination,
  EmptyState,
} from '@/components/ui'
import { PageHeader } from '@/components/layout/PageHeader'
import type { PaginatedResult, VoiceCallDto } from '@/types'
import { format } from 'date-fns'
import { nanoid } from 'nanoid'

function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return '—'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function InitiateCallModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({ to: '', from: '', record: false })

  const mutation = useMutation({
    mutationFn: () => voiceApi.initiateCall({ ...form }, nanoid()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['voice'] })
      onClose()
    },
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <Card className="w-full max-w-md">
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Initiate Call</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-white text-lg">×</button>
        </div>
        <div className="p-6 space-y-4">
          {(['to', 'from'] as const).map((field) => (
            <div key={field}>
              <label className="block text-xs font-medium text-gray-400 mb-1.5 capitalize">{field}</label>
              <input
                type="text"
                value={form[field]}
                onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                placeholder="+1234567890"
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          ))}
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.record}
              onChange={(e) => setForm({ ...form, record: e.target.checked })}
              className="rounded"
            />
            <span className="text-sm text-gray-300">Record call</span>
          </label>
          {mutation.error && (
            <p className="text-xs text-red-400">{(mutation.error as Error).message}</p>
          )}
          <div className="flex gap-3 pt-2">
            <Button variant="secondary" onClick={onClose} className="flex-1">Cancel</Button>
            <Button
              className="flex-1"
              loading={mutation.isPending}
              onClick={() => mutation.mutate()}
              disabled={!form.to || !form.from}
            >
              <PhoneCall className="w-4 h-4" />
              Call
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}

export function VoicePage() {
  const [page, setPage] = useState(1)
  const [showModal, setShowModal] = useState(false)

  const { data, isLoading } = useQuery<PaginatedResult<VoiceCallDto>>({
    queryKey: ['voice', { page }],
    queryFn: () => voiceApi.list({ page, limit: 20 }),
    refetchInterval: 10_000,
  })

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Voice"
        description="Inbound & outbound calls"
        actions={
          <Button onClick={() => setShowModal(true)}>
            <PhoneCall className="w-4 h-4" />
            Initiate Call
          </Button>
        }
      />

      {showModal && <InitiateCallModal onClose={() => setShowModal(false)} />}

      <div className="px-8 py-6">
        <Card>
          {isLoading ? (
            <div className="flex justify-center py-16"><Spinner /></div>
          ) : data?.data.length === 0 ? (
            <EmptyState
              title="No calls yet"
              description="Initiate or receive your first call"
              icon={<Phone className="w-12 h-12" />}
            />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>ID</Th>
                    <Th>Direction</Th>
                    <Th>From</Th>
                    <Th>To</Th>
                    <Th>Status</Th>
                    <Th>Duration</Th>
                    <Th>Recording</Th>
                    <Th>Started</Th>
                  </tr>
                </thead>
                <tbody>
                  {data?.data.map((call) => (
                    <tr key={call.id} className="hover:bg-gray-800/30 transition-colors">
                      <Td>
                        <span className="font-mono text-xs text-gray-500">{call.id.slice(0, 8)}…</span>
                      </Td>
                      <Td>
                        <Badge variant={call.direction === 'INBOUND' ? 'info' : 'purple'}>
                          {call.direction}
                        </Badge>
                      </Td>
                      <Td><span className="font-mono text-xs">{call.from}</span></Td>
                      <Td><span className="font-mono text-xs">{call.to}</span></Td>
                      <Td><CallStatusBadge status={call.status} /></Td>
                      <Td>
                        <span className="font-mono text-xs tabular-nums">
                          {formatDuration(call.duration)}
                        </span>
                      </Td>
                      <Td>
                        {call.recordingUrl ? (
                          <a
                            href={call.recordingUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-blue-400 hover:underline"
                          >
                            Listen
                          </a>
                        ) : (
                          <span className="text-gray-600">—</span>
                        )}
                      </Td>
                      <Td>
                        <span className="text-xs text-gray-500 tabular-nums">
                          {format(new Date(call.createdAt), 'MMM d, HH:mm')}
                        </span>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              {data && (
                <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onPageChange={setPage} />
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
