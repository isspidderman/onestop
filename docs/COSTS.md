# Hosting and maintenance cost estimate

Estimates for the AWS Mumbai layout in [DEPLOYMENT.md](DEPLOYMENT.md), checked against public price pages in December 2026. Prices change and exclude GST unless stated; confirm in the [AWS Pricing Calculator](https://calculator.aws/) before committing. USD converted at roughly ₹85 per $1.

## Monthly infrastructure

| Item | Launch (pilot, up to ~5,000 students) | Growth (~50,000 students, admission season peaks) |
| --- | --- | --- |
| App compute (1 small instance or Fargate task; 2+ with autoscaling for growth) | $15–30 | $80–200 |
| PostgreSQL on RDS (db.t4g.micro ≈ $15/month compute in Mumbai at launch; db.t4g.medium Multi-AZ for growth) + storage and backups | $20–30 | $150–250 |
| Load balancer / CloudFront and TLS | $20–25 | $30–60 |
| S3 storage (documents average ~3 MB each, ~10 per student) and requests | under $5 | $5–15 |
| ClamAV container | $10–15 | $15–30 |
| Email (SES, about $0.10 per 1,000 emails) | under $5 | $5–15 |
| Monitoring and logs (CloudWatch) | $5–10 | $20–50 |
| **Infrastructure total** | **about $75–120 (₹6,500–10,000)** | **about $300–600 (₹25,000–51,000)** |

## Per-use costs

| Item | Cost |
| --- | --- |
| Razorpay standard fee | 2% of each transaction plus 18% GST on the fee: about ₹0.47 on a ₹20 platform fee (OneStop keeps about ₹19.53 before its own taxes). Setup and maintenance are ₹0. Some methods (for example certain UPI, RuPay or international cards) are priced differently; check your Razorpay agreement. |
| SMS OTP (MSG91 or similar, DLT-registered) | roughly ₹0.15–0.30 per SMS; one to two per student for phone verification |
| Domain | about ₹1,000 a year |

## People and services (the larger cost)

| Item | Estimate |
| --- | --- |
| Maintenance developer (security patches, dependency updates, bug fixes, new university forms) | 0.5 to 1 full-time engineer |
| Form operations (keeping each university's form and deadlines accurate each admission cycle) | about 2–6 hours per form per cycle, more for complex forms |
| External penetration test before launch, then yearly | commonly ₹1.5–5 lakh per engagement in India, depending on scope |
| Legal review of privacy notice and terms, DPDP compliance | one-off fee plus periodic review |
| Chartered accountant (GST registration and filings) | monthly retainer |

## Break-even view

At ₹19.53 net per paid application, infrastructure at launch (≈₹10,000 a month) is covered by roughly 510 paid applications a month. People costs, not hosting, set the real break-even point.

## Sources

- Razorpay pricing: https://razorpay.com/pricing (2% standard fee, 18% GST, ₹0 setup and maintenance)
- Amazon RDS db.t4g.micro in Mumbai, about $15/month on demand: https://www.bytebase.com/dbcost/rds/instance/db.t4g.micro.md (compute only; storage, backups and transfer are extra)
- Amazon RDS for PostgreSQL pricing: https://aws.amazon.com/rds/postgresql/pricing
- Vercel pricing, if you host the app there instead (Pro is $20 per seat per month plus usage): https://vercel.com/docs/pricing

Ranges other than the sourced figures are planning estimates based on typical usage and should be checked with the calculator for your actual traffic.
