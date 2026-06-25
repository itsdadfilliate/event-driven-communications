# AWS Deployment Guide

## Recommended Architecture

```
Internet
   │
   ▼
CloudFront (CDN + WAF)
   │
   ├── /api/*  ──► ALB ──► ECS Fargate (backend)
   │                              │
   └── /*     ──► S3 (frontend)   ├── RDS Aurora PostgreSQL (Multi-AZ)
                                  ├── ElastiCache Redis (cluster mode)
                                  └── Secrets Manager (all secrets)
```

## Services Used

| Service | Purpose |
|---------|---------|
| ECS Fargate | Stateless backend containers (auto-scaling) |
| RDS Aurora Serverless v2 | PostgreSQL — auto-scales 0.5–64 ACU |
| ElastiCache Redis | BullMQ queues + idempotency cache |
| S3 + CloudFront | Frontend static assets + CDN |
| ALB | Load balancing + health checks |
| Secrets Manager | All credentials (never in env vars in prod) |
| ECR | Docker image registry |
| CloudWatch | Logs + metrics + alarms |
| SQS (optional) | Alternative to Redis for durability-critical queues |

## Quick Deploy Steps

### 1. Build and push images
```bash
# Authenticate with ECR
aws ecr get-login-password --region us-east-1 | \
  docker login --username AWS --password-stdin ACCOUNT_ID.dkr.ecr.us-east-1.amazonaws.com

# Build and push backend
docker build -f infra/Dockerfile.backend -t cpaas-backend ./backend
docker tag cpaas-backend:latest ACCOUNT_ID.dkr.ecr.us-east-1.amazonaws.com/cpaas-backend:latest
docker push ACCOUNT_ID.dkr.ecr.us-east-1.amazonaws.com/cpaas-backend:latest

# Build and push frontend
docker build -f infra/Dockerfile.frontend -t cpaas-frontend ./frontend
docker tag cpaas-frontend:latest ACCOUNT_ID.dkr.ecr.us-east-1.amazonaws.com/cpaas-frontend:latest
docker push ACCOUNT_ID.dkr.ecr.us-east-1.amazonaws.com/cpaas-frontend:latest
```

### 2. Store secrets
```bash
aws secretsmanager create-secret \
  --name cpaas/database-url \
  --secret-string "postgresql://user:pass@aurora-cluster.cluster-xxx.us-east-1.rds.amazonaws.com:5432/cpaas_db"
```

### 3. Register and run task definition
```bash
aws ecs register-task-definition --cli-input-json file://infra/aws/ecs-task-definition.json
aws ecs update-service --cluster cpaas --service cpaas-backend --task-definition cpaas-backend
```

## Scaling

- Backend: ECS Service Auto Scaling on CPU/memory (target 60% CPU)
- Redis: ElastiCache cluster mode with 2 shards
- DB: Aurora Serverless v2 scales automatically with load
- Frontend: CloudFront handles any scale natively

## Security Checklist

- [ ] All secrets in Secrets Manager (never plaintext env vars)
- [ ] ECS tasks in private subnets only
- [ ] ALB in public subnet, ECS in private
- [ ] Security groups: ALB → ECS (3001 only), ECS → RDS (5432), ECS → Redis (6379)
- [ ] WAF rules on CloudFront (rate limiting, geo-blocking)
- [ ] Enable RDS encryption at rest
- [ ] Enable ElastiCache in-transit encryption
- [ ] JWT_SECRET rotated every 90 days via Secrets Manager rotation
