import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Bot, Play, Plus, Zap } from 'lucide-react'
import { aiApi } from '@/lib/api'
import {
  Button,
  Card,
  CardHeader,
  CardBody,
  Spinner,
  WorkflowStatusBadge,
  RunStatusBadge,
  Badge,
  EmptyState,
  Table,
  Th,
  Td,
  Pagination,
} from '@/components/ui'
import { PageHeader } from '@/components/layout/PageHeader'
import type { PaginatedResult, AIWorkflowDto, WorkflowRunDto } from '@/types'
import { format } from 'date-fns'

const WORKFLOW_TYPES = [
  'SMS_TRIAGE',
  'VOICE_TRANSCRIPTION',
  'LEAD_QUALIFICATION',
  'SUPPORT_ROUTING',
  'CUSTOM',
] as const

function CreateWorkflowModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({
    name: '',
    description: '',
    type: 'SMS_TRIAGE' as (typeof WORKFLOW_TYPES)[number],
    config: '{}',
  })

  const mutation = useMutation({
    mutationFn: () =>
      aiApi.createWorkflow({
        ...form,
        config: JSON.parse(form.config),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ai-workflows'] })
      onClose()
    },
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <Card className="w-full max-w-lg">
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Create AI Workflow</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-white text-lg">×</button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1.5">Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="My Workflow"
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1.5">Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1.5">Type</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as (typeof WORKFLOW_TYPES)[number] })}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              {WORKFLOW_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1.5">Config (JSON)</label>
            <textarea
              value={form.config}
              onChange={(e) => setForm({ ...form, config: e.target.value })}
              rows={4}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>
          {mutation.error && (
            <p className="text-xs text-red-400">{(mutation.error as Error).message}</p>
          )}
          <div className="flex gap-3 pt-2">
            <Button variant="secondary" onClick={onClose} className="flex-1">Cancel</Button>
            <Button
              className="flex-1"
              loading={mutation.isPending}
              onClick={() => mutation.mutate()}
              disabled={!form.name}
            >
              Create
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}

function WorkflowCard({ workflow }: { workflow: AIWorkflowDto }) {
  const qc = useQueryClient()
  const [showRuns, setShowRuns] = useState(false)

  const activate = useMutation({
    mutationFn: () => aiApi.activateWorkflow(workflow.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ai-workflows'] }),
  })

  const trigger = useMutation({
    mutationFn: () => aiApi.triggerRun(workflow.id, { triggeredAt: new Date().toISOString() }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ai-runs', workflow.id] }),
  })

  const { data: runs } = useQuery<PaginatedResult<WorkflowRunDto>>({
    queryKey: ['ai-runs', workflow.id, 1],
    queryFn: () => aiApi.listRuns(workflow.id, { page: 1, limit: 5 }),
    enabled: showRuns,
  })

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-purple-900/50 rounded-lg flex items-center justify-center flex-none">
              <Bot className="w-4 h-4 text-purple-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">{workflow.name}</p>
              <p className="text-xs text-gray-500 mt-0.5">{workflow.description ?? workflow.type}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-none">
            <WorkflowStatusBadge status={workflow.status} />
            <Badge variant="default">{workflow.type}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardBody>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="text-xs text-gray-500">
              {workflow._count?.runs ?? 0} runs
            </span>
            <span className="text-xs text-gray-600">
              Created {format(new Date(workflow.createdAt), 'MMM d')}
            </span>
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowRuns(!showRuns)}
            >
              {showRuns ? 'Hide runs' : 'Show runs'}
            </Button>
            {workflow.status !== 'ACTIVE' && (
              <Button
                variant="secondary"
                size="sm"
                loading={activate.isPending}
                onClick={() => activate.mutate()}
              >
                Activate
              </Button>
            )}
            <Button
              size="sm"
              loading={trigger.isPending}
              disabled={workflow.status !== 'ACTIVE'}
              onClick={() => trigger.mutate()}
            >
              <Play className="w-3.5 h-3.5" />
              Run
            </Button>
          </div>
        </div>

        {showRuns && (
          <div className="mt-4 border-t border-gray-800 pt-4">
            {runs?.data.length === 0 ? (
              <p className="text-xs text-gray-600 text-center py-4">No runs yet</p>
            ) : (
              <div className="space-y-2">
                {runs?.data.map((run) => (
                  <div key={run.id} className="flex items-center gap-3 text-xs">
                    <span className="font-mono text-gray-600">{run.id.slice(0, 8)}</span>
                    <RunStatusBadge status={run.status} />
                    <span className="text-gray-500 ml-auto tabular-nums">
                      {run.startedAt ? format(new Date(run.startedAt), 'MMM d HH:mm') : '—'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  )
}

export function AIWorkflowsPage() {
  const [page, setPage] = useState(1)
  const [showCreate, setShowCreate] = useState(false)

  const { data, isLoading } = useQuery<PaginatedResult<AIWorkflowDto>>({
    queryKey: ['ai-workflows', { page }],
    queryFn: () => aiApi.listWorkflows({ page, limit: 10 }),
    refetchInterval: 15_000,
  })

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="AI Workflows"
        description="Configure and trigger AI agent workflows"
        actions={
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="w-4 h-4" />
            Create Workflow
          </Button>
        }
      />

      {showCreate && <CreateWorkflowModal onClose={() => setShowCreate(false)} />}

      <div className="px-8 py-6">
        {isLoading ? (
          <div className="flex justify-center py-16"><Spinner /></div>
        ) : data?.data.length === 0 ? (
          <EmptyState
            title="No workflows yet"
            description="Create your first AI workflow to get started"
            icon={<Zap className="w-12 h-12" />}
          />
        ) : (
          <div className="space-y-4">
            {data?.data.map((workflow) => (
              <WorkflowCard key={workflow.id} workflow={workflow} />
            ))}
            {data && data.meta.totalPages > 1 && (
              <Card>
                <Pagination
                  page={data.meta.page}
                  totalPages={data.meta.totalPages}
                  onPageChange={setPage}
                />
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
