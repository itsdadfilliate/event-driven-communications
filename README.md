# CPaaS Platform

A production-grade, AI-first Communications Platform as a Service (CPaaS) starter built on a modern TypeScript stack. Demonstrates senior engineering patterns: clean module boundaries, idempotent event processing, retry-safe webhook handling, structured logging, and scalable AWS-ready infrastructure.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Backend runtime** | Node.js 20, TypeScript 5 (ESM) |
| **HTTP framework** | Fastify 4 (2–3× faster than Express) |
| **ORM** | Prisma 5 + PostgreSQL 16 |
| **Queue / workers** | BullMQ 5 + Redis 7 |
| **Validation** | Zod (runtime + type inference) |
| **Logging** | Pino (structured JSON, redaction) |
| **Auth** | JWT via @fastify/jwt |
| **Frontend** | React 18 + Vite 5 |
| **Data fetching** | TanStack Query v5 |
| **Routing** | React Router v6 |
| **State** | Zustand 4 (persist) |
| **Styling** | Tailwind CSS 3 |
| **Charts** | Recharts 2 |
| **Infrastructure** | Docker, AWS ECS Fargate, RDS Aurora, ElastiCache |

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     Frontend (React)                     │
│  Dashboard │ Messages │ Voice │ AI Workflows │ Audit Log │
└─────────────────────────┬───────────────────────────────┘
                          │ HTTP / REST
┌─────────────────────────▼───────────────────────────────┐
│                  Fastify API Server                       │
│                                                          │
│  Routes → Services → Repositories → Prisma → PostgreSQL  │
│                                                          │
│  Middleware: JWT auth, rate limit, idempotency, CORS     │
└──────┬──────────────────────────────────────────┬────────┘
       │ Enqueue jobs                              │ Webhook ingestion
┌──────▼──────────────────────────────────────────▼────────┐
│                    BullMQ (Redis)                         │
│                                                          │
│  outbound-messages │ webhook-events │ ai-workflow-runs   │
│  voice-events                                            │
└──────┬────────────────────────────────────────────────────┘
       │ Workers consume jobs
┌──────▼────────────────────────────────────────────────────┐
│                 Worker Processes                           │
│  • Outbound message dispatch (20 concurrent, 50/s limit)  │
│  • Webhook event routing (Twilio, Vonage, generic)        │
│  • AI workflow execution (5 concurrent, exponential retry) │
│  • Voice event dispatch                                   │
└───────────────────────────────────────────────────────────┘
```

### Module Boundaries

```
backend/src/
├── config/          # Zod-validated env config (fail-fast on startup)
├── lib/             # Infrastructure clients (db, logger, queue)
├── middleware/       # Fastify hooks (auth, errors, idempotency)
├── repositories/    # Data access layer — only place Prisma is called
├── services/        # Business logic — orchestrates repos + queues
├── events/          # Webhook ingestion + idempotent event routing
├── workers/         # BullMQ consumers for all queue names
├── routes/          # HTTP handlers — thin, delegate to services
└── types/           # Shared TypeScript interfaces
```

### Key Design Decisions

**Why Fastify over Express?**
Fastify is 2–3× faster, ships with a JSON schema validation pipeline, has first-class TypeScript support, and includes Pino logging built in. No reason to use Express in 2024+.

**Why BullMQ over SQS for the starter?**
BullMQ gives you a complete job lifecycle (delay, retry, rate limiting, priority, deduplication by `jobId`, dead-letter) backed by Redis. It's a single dependency vs. an AWS SDK integration. For production at scale, you can swap the queue transport for SQS/SNS without touching service code — only the worker layer changes.

**Idempotency**
Two layers:
1. HTTP middleware checks an `Idempotency-Key` header against a Redis cache and replays the stored response if found (24h TTL).
2. BullMQ deduplicates jobs by `jobId` — sending the same `idempotencyKey` twice enqueues exactly one job.
3. Webhook ingestion hashes payload content and stores the hash to skip true duplicate deliveries.

**Webhook Safety**
Webhooks are ingested synchronously (fast path: write + enqueue), then processed asynchronously by a worker. If processing fails, BullMQ retries with exponential backoff (1s → 2s → 4s). After 3 failures the event is marked `DEAD_LETTERED` for manual inspection.

**Audit Log**
All mutations write an `AuditLog` record via `auditService.log()` — fire-and-forget (errors are logged but never surfaced to callers). This keeps the audit path non-blocking and decoupled from business logic.

---

## Local Development Setup

### Prerequisites
- Node.js ≥ 20
- Docker + Docker Compose
- pnpm or npm

### 1. Start infrastructure

```bash
# From the infra/ directory:
docker compose up postgres redis -d
```

### 2. Backend

```bash
cd backend

# Install deps
npm install

# Copy and configure env
cp .env.example .env
# Edit .env — at minimum set JWT_SECRET and DEMO_API_KEY

# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate

# Start dev server (tsx watch — hot reload)
npm run dev
```

API available at: `http://localhost:3001`
Swagger docs at: `http://localhost:3001/docs`

### 3. Frontend

```bash
cd frontend

# Install deps
npm install

# Start Vite dev server (proxies /api → localhost:3001)
npm run dev
```

UI available at: `http://localhost:5173`

### 4. Login

Use the `DEMO_API_KEY` value you set in `backend/.env`. Enter it on the login screen.

---

## API Reference

### Authentication
All endpoints (except `/health`, `/ready`, `/auth/token`, and webhook endpoints) require a Bearer JWT.

```
POST /api/v1/auth/token
Body: { "apiKey": "your_demo_api_key" }
→ { "token": "eyJ..." }
```

### Messages
```
GET    /api/v1/messages              List messages (paginated, filterable)
GET    /api/v1/messages/stats        Aggregate stats
GET    /api/v1/messages/:id          Get by ID
POST   /api/v1/messages              Send message (supports Idempotency-Key header)
```

### Voice
```
GET    /api/v1/voice                 List calls
GET    /api/v1/voice/stats           Aggregate stats
GET    /api/v1/voice/:id             Get by ID
POST   /api/v1/voice/calls           Initiate call
```

### AI Workflows
```
GET    /api/v1/ai/workflows          List workflows
GET    /api/v1/ai/workflows/stats    Stats
POST   /api/v1/ai/workflows          Create workflow
GET    /api/v1/ai/workflows/:id      Get by ID
POST   /api/v1/ai/workflows/:id/activate   Activate
POST   /api/v1/ai/workflows/:id/runs       Trigger run
GET    /api/v1/ai/workflows/:id/runs       List runs
```

### Webhooks (no auth — signature verified)
```
POST   /api/v1/webhooks/twilio/messages    Twilio message status / inbound
POST   /api/v1/webhooks/twilio/voice       Twilio call events
POST   /api/v1/webhooks/vonage             Vonage events
POST   /api/v1/webhooks/generic/:src/:evt  Generic (testing)
```

### Audit Log
```
GET    /api/v1/audit                 Query audit log (filterable, paginated)
```

### Health
```
GET    /health     Liveness (always 200 if server is up)
GET    /ready      Readiness (checks DB connection)
```

---

## Connecting a Real Provider

The workers and services have clear "dispatch" boundaries. To wire up Twilio:

```typescript
// In backend/src/workers/index.ts, outboundMessageWorker handler:
import twilio from 'twilio'
const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)

const result = await client.messages.create({
  to: data.to,
  from: data.from,
  body: data.body,
})

// Store the SID for status callbacks
await db.message.update({
  where: { id: data.messageId },
  data: { status: 'SENT', externalId: result.sid, sentAt: new Date() },
})
```

---

## Docker Compose (Full Stack)

```bash
# From the infra/ directory:
docker compose up --build
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:3001
- Swagger: http://localhost:3001/docs

---

## Production Deployment (AWS)

See [`infra/aws/README.md`](infra/aws/README.md) for the full ECS Fargate deployment guide.

**Key services:**
- **ECS Fargate** — stateless backend (auto-scale on CPU)
- **RDS Aurora Serverless v2** — PostgreSQL (auto-scales with load)
- **ElastiCache Redis** — BullMQ + idempotency cache
- **CloudFront + S3** — frontend CDN
- **Secrets Manager** — all credentials (never plaintext in task definitions)

---

## Environment Variables

See [`backend/.env.example`](backend/.env.example) for the full reference.

---

## Project Structure

```
cpaas-platform/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma          # Full data model
│   ├── src/
│   │   ├── config/index.ts        # Zod env validation
│   │   ├── lib/                   # db, logger, queue clients
│   │   ├── middleware/            # auth, errors, idempotency
│   │   ├── repositories/          # Prisma data access
│   │   ├── services/              # Business logic
│   │   ├── events/                # Webhook processor
│   │   ├── workers/               # BullMQ consumers
│   │   ├── routes/                # Fastify route handlers
│   │   ├── types/                 # Shared TypeScript types
│   │   └── server.ts              # App entry point
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/            # AppLayout, PageHeader
│   │   │   └── ui/                # Button, Card, Badge, Table…
│   │   ├── lib/                   # api client, queryClient, utils
│   │   ├── pages/                 # Dashboard, Messages, Voice, AI, Audit
│   │   ├── store/                 # Zustand auth store
│   │   ├── types/                 # Shared DTOs (mirrors backend)
│   │   ├── App.tsx                # Router + auth guard
│   │   └── main.tsx               # React 18 entry
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   └── tailwind.config.ts
│
└── infra/
    ├── docker-compose.yml
    ├── Dockerfile.backend
    ├── Dockerfile.frontend
    └── aws/
        ├── ecs-task-definition.json
        └── README.md
```

---

## Extending This Platform

| Goal | Where to change |
|---|---|
| Add a new channel (e.g. Email) | Add `EMAIL` to `Channel` enum in schema, add service method, add route |
| Add a new AI provider (Bedrock, Anthropic) | Replace `runAIStep()` in `ai-agent.service.ts` |
| Add new webhook source | Add a handler in `events/processor.ts` `routeWebhookEvent()` |
| Add rate limiting per account | Extend `@fastify/rate-limit` with a custom keyGenerator |
| Add WebSocket for real-time updates | Register `@fastify/websocket` plugin, emit from workers |
| Replace Redis with SQS | Swap `lib/queue.ts` — service/worker interfaces stay the same |
