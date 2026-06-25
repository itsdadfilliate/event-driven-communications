import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Send, MessageSquare } from 'lucide-react'
import { messagesApi } from '@/lib/api'
import {
  Button,
  Card,
  Spinner,
  Table,
  Th,
  Td,
  MessageStatusBadge,
  Badge,
  Pagination,
  EmptyState,
} from '@/components/ui'
import { PageHeader } from '@/components/layout/PageHeader'
import type { PaginatedResult, MessageDto } from '@/types'
import { format } from 'date-fns'
import { nanoid } from 'nanoid'

function SendMessageModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({
    to: '',
    from: '',
    body: '',
    channel: 'SMS' as const,
  })

  const mutation = useMutation({
    mutationFn: () => messagesApi.send(form, nanoid()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['messages'] })
      onClose()
    },
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <Card className="w-full max-w-md">
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Send Message</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-white text-lg leading-none">×</button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1.5">Channel</label>
            <select
              value={form.channel}
              onChange={(e) => setForm({ ...form, channel: e.target.value as 'SMS' })}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              <option value="SMS">SMS</option>
              <option value="RCS">RCS</option>
              <option value="WHATSAPP">WhatsApp</option>
            </select>
          </div>
          {(['to', 'from', 'body'] as const).map((field) => (
            <div key={field}>
              <label className="block text-xs font-medium text-gray-400 mb-1.5 capitalize">{field}</label>
              {field === 'body' ? (
                <textarea
                  value={form[field]}
                  onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                  rows={3}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 resize-none"
                  placeholder="Message body..."
                />
              ) : (
                <input
                  type="text"
                  value={form[field]}
                  onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                  placeholder={field === 'to' ? '+1234567890' : '+0987654321'}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              )}
            </div>
          ))}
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
              <Send className="w-4 h-4" />
              Send
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}

export function MessagesPage() {
  const [page, setPage] = useState(1)
  const [showSend, setShowSend] = useState(false)

  const { data, isLoading } = useQuery<PaginatedResult<MessageDto>>({
    queryKey: ['messages', { page }],
    queryFn: () => messagesApi.list({ page, limit: 20 }),
    refetchInterval: 10_000,
  })

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Messages"
        description="SMS, RCS, and WhatsApp traffic"
        actions={
          <Button onClick={() => setShowSend(true)}>
            <Send className="w-4 h-4" />
            Send Message
          </Button>
        }
      />

      {showSend && <SendMessageModal onClose={() => setShowSend(false)} />}

      <div className="px-8 py-6">
        <Card>
          {isLoading ? (
            <div className="flex justify-center py-16"><Spinner /></div>
          ) : data?.data.length === 0 ? (
            <EmptyState
              title="No messages yet"
              description="Send your first message to get started"
              icon={<MessageSquare className="w-12 h-12" />}
            />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>ID</Th>
                    <Th>Direction</Th>
                    <Th>Channel</Th>
                    <Th>From</Th>
                    <Th>To</Th>
                    <Th>Body</Th>
                    <Th>Status</Th>
                    <Th>Created</Th>
                  </tr>
                </thead>
                <tbody>
                  {data?.data.map((msg) => (
                    <tr key={msg.id} className="hover:bg-gray-800/30 transition-colors">
                      <Td>
                        <span className="font-mono text-xs text-gray-500">{msg.id.slice(0, 8)}…</span>
                      </Td>
                      <Td>
                        <Badge variant={msg.direction === 'INBOUND' ? 'info' : 'purple'}>
                          {msg.direction}
                        </Badge>
                      </Td>
                      <Td>
                        <Badge variant="default">{msg.channel}</Badge>
                      </Td>
                      <Td>
                        <span className="font-mono text-xs">{msg.from}</span>
                      </Td>
                      <Td>
                        <span className="font-mono text-xs">{msg.to}</span>
                      </Td>
                      <Td>
                        <span className="text-gray-400 truncate max-w-[200px] block">
                          {msg.body ?? <span className="text-gray-600 italic">media</span>}
                        </span>
                      </Td>
                      <Td><MessageStatusBadge status={msg.status} /></Td>
                      <Td>
                        <span className="text-xs text-gray-500 tabular-nums">
                          {format(new Date(msg.createdAt), 'MMM d, HH:mm')}
                        </span>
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
