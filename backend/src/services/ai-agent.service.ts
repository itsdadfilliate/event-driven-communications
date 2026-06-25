import { aiWorkflowRepository } from '../repositories/ai-workflow.repository.js'
import { aiWorkflowQueue } from '../lib/queue.js'
import { auditService } from './audit.service.js'
import { NotFoundError, AppError } from '../middleware/errors.js'
import { logger } from '../lib/logger.js'
import { config } from '../config/index.js'
import type {
  AIWorkflowDto,
  WorkflowRunDto,
  WorkflowStep,
  PaginationQuery,
} from '../types/index.js'

export const aiAgentService = {
  async createWorkflow(data: {
    name: string
    description?: string
    type: string
    config: Record<string, unknown>
    metadata?: Record<string, unknown>
  }, actor?: string): Promise<AIWorkflowDto> {
    const workflow = await aiWorkflowRepository.createWorkflow(data)

    auditService.log({
      action: 'AI_WORKFLOW_CREATED',
      actor,
      resourceType: 'AIWorkflow',
      resourceId: workflow.id,
      metadata: { name: workflow.name, type: workflow.type },
      workflowId: workflow.id,
    })

    return workflow
  },

  async findWorkflowById(id: string): Promise<AIWorkflowDto> {
    const workflow = await aiWorkflowRepository.findWorkflowById(id)
    if (!workflow) throw new NotFoundError('AIWorkflow', id)
    return workflow
  },

  async listWorkflows(pagination: PaginationQuery) {
    return aiWorkflowRepository.listWorkflows(pagination)
  },

  async activateWorkflow(id: string, actor?: string): Promise<AIWorkflowDto> {
    const workflow = await this.findWorkflowById(id)
    if (workflow.status === 'ARCHIVED') {
      throw new AppError('Cannot activate an archived workflow', 400, 'INVALID_STATUS')
    }
    const updated = await aiWorkflowRepository.updateWorkflowStatus(id, 'ACTIVE')
    auditService.log({
      action: 'AI_WORKFLOW_ACTIVATED',
      actor,
      resourceType: 'AIWorkflow',
      resourceId: id,
      workflowId: id,
    })
    return updated
  },

  /**
   * Trigger a workflow run. The run itself is executed asynchronously in the worker.
   */
  async triggerRun(
    workflowId: string,
    input: Record<string, unknown>,
    actor?: string,
  ): Promise<WorkflowRunDto> {
    if (!config.ENABLE_AI_WORKFLOWS) {
      throw new AppError('AI workflows are disabled', 503, 'FEATURE_DISABLED')
    }

    const workflow = await this.findWorkflowById(workflowId)
    if (workflow.status !== 'ACTIVE') {
      throw new AppError(
        `Workflow is ${workflow.status.toLowerCase()} and cannot be triggered`,
        400,
        'WORKFLOW_NOT_ACTIVE',
      )
    }

    const run = await aiWorkflowRepository.createRun({ workflowId, input })

    await aiWorkflowQueue.add(
      'execute-workflow',
      { runId: run.id, workflowId, input },
      { jobId: run.id },
    )

    auditService.log({
      action: 'AI_WORKFLOW_RUN_TRIGGERED',
      actor,
      resourceType: 'WorkflowRun',
      resourceId: run.id,
      metadata: { workflowId },
      workflowId,
      workflowRunId: run.id,
    })

    logger.info({ runId: run.id, workflowId }, 'AI workflow run queued')
    return run
  },

  async listRuns(workflowId: string, pagination: PaginationQuery) {
    // Verify workflow exists
    await this.findWorkflowById(workflowId)
    return aiWorkflowRepository.listRuns(workflowId, pagination)
  },

  async getStats() {
    return aiWorkflowRepository.getStats()
  },

  /**
   * Execute a workflow run. Called by the BullMQ worker.
   * This is where the actual AI logic runs.
   */
  async executeRun(runId: string, workflowId: string, input: Record<string, unknown>) {
    const workflow = await aiWorkflowRepository.findWorkflowById(workflowId)
    if (!workflow) {
      throw new Error(`Workflow ${workflowId} not found`)
    }

    await aiWorkflowRepository.updateRun(runId, {
      status: 'RUNNING',
      startedAt: new Date(),
    })

    const steps: WorkflowStep[] = []

    try {
      // Step 1: Validate input
      const validateStep: WorkflowStep = { name: 'validate_input', status: 'running' }
      steps.push(validateStep)
      await aiWorkflowRepository.updateRun(runId, { steps })

      validateStep.status = 'completed'
      validateStep.output = { valid: true }

      // Step 2: Execute AI logic (abstracted — plug in OpenAI, Bedrock, etc.)
      const aiStep: WorkflowStep = { name: 'ai_inference', status: 'running' }
      steps.push(aiStep)
      await aiWorkflowRepository.updateRun(runId, { steps })

      const aiResult = await runAIStep(workflow.type, workflow.config, input)
      aiStep.status = 'completed'
      aiStep.output = aiResult

      // Step 3: Post-process and route
      const routeStep: WorkflowStep = { name: 'route_output', status: 'running' }
      steps.push(routeStep)
      await aiWorkflowRepository.updateRun(runId, { steps })

      routeStep.status = 'completed'
      routeStep.output = { routed: true, destination: aiResult.destination }

      const finalOutput = {
        workflowType: workflow.type,
        result: aiResult,
        processedAt: new Date().toISOString(),
      }

      await aiWorkflowRepository.updateRun(runId, {
        status: 'COMPLETED',
        output: finalOutput,
        steps,
        completedAt: new Date(),
      })

      auditService.log({
        action: 'AI_WORKFLOW_RUN_COMPLETED',
        actor: 'system/worker',
        resourceType: 'WorkflowRun',
        resourceId: runId,
        workflowId,
        workflowRunId: runId,
      })

      logger.info({ runId, workflowId }, 'AI workflow run completed')
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error'

      // Mark failed steps
      const runningStep = steps.find((s) => s.status === 'running')
      if (runningStep) {
        runningStep.status = 'failed'
        runningStep.error = errorMessage
      }

      await aiWorkflowRepository.updateRun(runId, {
        status: 'FAILED',
        steps,
        errorMessage,
        completedAt: new Date(),
      })

      auditService.log({
        action: 'AI_WORKFLOW_RUN_FAILED',
        actor: 'system/worker',
        resourceType: 'WorkflowRun',
        resourceId: runId,
        metadata: { error: errorMessage },
        workflowId,
        workflowRunId: runId,
      })

      throw err // Let BullMQ handle retry
    }
  },
}

// ─── AI Step Abstraction ───────────────────────────────────────────────────────
// Swap this for OpenAI, AWS Bedrock, Anthropic, etc.

async function runAIStep(
  workflowType: string,
  workflowConfig: Record<string, unknown>,
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  // Simulated AI processing — replace with real LLM calls
  await new Promise((r) => setTimeout(r, 100)) // Simulate latency

  const destinations: Record<string, string> = {
    SMS_TRIAGE: 'support-queue',
    LEAD_QUALIFICATION: 'crm-pipeline',
    SUPPORT_ROUTING: 'tier-2-support',
    VOICE_TRANSCRIPTION: 'transcription-store',
    CUSTOM: 'custom-destination',
  }

  return {
    type: workflowType,
    confidence: 0.92,
    destination: destinations[workflowType] ?? 'default',
    summary: `Processed ${workflowType} workflow`,
    tags: ['ai-processed'],
    inputReceived: Object.keys(input),
    modelConfig: { model: workflowConfig['model'] ?? config.OPENAI_MODEL },
  }
}
