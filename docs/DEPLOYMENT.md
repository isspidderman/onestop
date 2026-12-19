# Deployment

## Recommended setup for launch

Keep student data in India and keep the moving parts few:

| Component | Recommendation |
| --- | --- |
| App | The Docker image in this repo on AWS (ECS Fargate, App Runner or a single EC2 / Lightsail instance) in **ap-south-1 (Mumbai)**, behind an Application Load Balancer or CloudFront with TLS |
| Database | Amazon RDS for PostgreSQL 16, Mumbai, automated backups with point-in-time recovery, encryption at rest, `DATABASE_SSL=true` |
| Files | Private S3 bucket in Mumbai: Block Public Access on, SSE-S3 or SSE-KMS, versioning on, lifecycle rule for old versions |
| Malware scanning | `clamav/clamav` container (clamd on port 3310) on the same private network, with freshclam updates; `SCANNER=clamav` |
| Email | Amazon SES (Mumbai) or any SMTP provider via `SMTP_URL`; SPF, DKIM and DMARC on the sending domain |
| SMS OTP | MSG91 (`SMS_DRIVER=msg91`) with a DLT-registered sender and template, as TRAI rules require |
| Payments | Razorpay live keys, webhook configured (below) |
| Scheduler | EventBridge / cron running `npm run jobs:reminders` hourly |

Vercel (region `bom1`) also works for the app, but the app must then reach ClamAV and the database over the public internet with TLS and IP allow-listing, so the all-AWS layout is simpler.

## Environment

Copy `.env.example` and set at least:

| Variable | Production value |
| --- | --- |
| `NODE_ENV` | `production` |
| `APP_URL` | `https://your-domain` (used in emails and Origin checks) |
| `DATABASE_URL`, `DATABASE_SSL=true` | RDS connection string |
| `APP_SECRET`, `ENCRYPTION_KEY` | `openssl rand -base64 32` each; store in AWS Secrets Manager; never reuse between environments |
| `STORAGE_DRIVER=s3`, `S3_BUCKET`, `S3_REGION` | Use an IAM role for the task instead of static keys where possible |
| `SCANNER=clamav`, `CLAMAV_HOST`, `CLAMAV_PORT` | |
| `PAYMENTS_PROVIDER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | The app refuses to start payments with `mock` in production |
| `EMAIL_DRIVER=smtp`, `SMTP_URL`, `EMAIL_FROM` | |
| `SMS_DRIVER=msg91`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` | |
| `TRUST_PROXY=true` | Only if your load balancer overwrites `X-Forwarded-For` |

## Release steps

```bash
docker build -t onestop .
docker run --env-file prod.env onestop npm run db:migrate   # release step, before switching traffic
docker run --env-file prod.env onestop npm run db:seed      # first deploy only: roles, permissions, products
docker run --env-file prod.env onestop npm run admin:create -- --email you@yourorg --role super_admin
```

Then run the new image behind the load balancer. Migrations are forward-only SQL in `drizzle/`; write additive migrations (add columns, backfill, then switch code) so the old and new versions can run side by side during a deploy.

In production the seed adds no demo universities or demo accounts unless `SEED_DEMO_DATA=true`. Add real universities through the admin panel, and only mark one verified after checking its details with the university, and as a partner only with a signed agreement.

## Razorpay

1. In the Razorpay dashboard, create API keys (test first, then live).
2. Add a webhook to `https://your-domain/api/webhooks/razorpay` with a strong secret, subscribed to `payment.captured`, `payment.failed` and `refund.processed`.
3. Set the three `RAZORPAY_*` variables.
4. Run one test-mode payment end to end on staging, including a refund, before switching to live keys.
5. Reconcile daily: compare Razorpay settlements with `payments` where `status = 'paid'` (admin Payments page lists provider ids).

## Backups and recovery

- RDS automated backups (7 to 35 days) plus a weekly snapshot copied to a second region.
- S3 versioning, plus replication to a second bucket if budget allows.
- Run a restore drill before launch and every quarter: restore the latest snapshot to a new instance and point a staging app at it.

## Monitoring

- Load balancer health check on `/` (or add a `/api/health` route that checks the database).
- CloudWatch alarms for 5xx rate, p95 latency, RDS CPU / free storage / connections, and ClamAV container health.
- Alert on webhook signature failures and on any `payments` stuck in `created` for over a day.
- Ship application logs to CloudWatch Logs; never log OTPs, tokens or document contents (the console email driver is for development only).

## Before real students use it

- External penetration test and fixes.
- Privacy notice and terms reviewed by a lawyer (the included pages are drafts), grievance officer named, retention schedule set.
- Verifiable guardian consent for under-18 applicants (see SECURITY.md).
- GST registration and invoice format checked by a chartered accountant (the ₹20 fee is a taxable service once registered).
