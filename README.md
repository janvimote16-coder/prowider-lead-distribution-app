# Prowider – Lead Generation & Automatic Distribution System

Live Demo: https://prowider-lead-distribution-app.vercel.app
Test Tools password: admin123

## Pages
- /request-service – public customer enquiry form (name, mobile, city, service, description)
- /dashboard – all 8 providers, quota, leads received, remaining quota, lead list. Auto-updates by polling, no refresh needed.
- /test-tools – protected by ADMIN_PASSWORD. Generate 1/10/20 simultaneous leads, duplicate test, webhook tests, quotas, pending allocations, retry.

## Tech Stack
Next.js (App Router), API Routes, Neon PostgreSQL (via Vercel), deployed on Vercel.

## Setup Locally
1. git clone this repo
2. npm install
3. Create .env.local with DATABASE_URL, ADMIN_PASSWORD, WEBHOOK_SECRET
4. npm run dev

## Database Design
Tables: services, providers, provider_services, leads, lead_assignments, rotation_state, payment_events, notifications.
Unique constraint on leads(mobile_number, service_type) prevents duplicate enquiries at DB level.
Unique constraint on lead_assignments(lead_id, provider_id) prevents double assignment.
Unique event_id on payment_events prevents duplicate webhook processing.

## Lead Distribution Rules
Every lead goes to exactly 3 providers, monthly quota 10 each.
- Service 1: Provider 1 mandatory + 2 by fair rotation from Providers 2,3,4
- Service 2: Provider 5 mandatory + 2 by fair rotation from Providers 6,7,8
- Service 3: Providers 1 and 4 mandatory + 1 by fair rotation from Providers 2,3,5,6,7,8
Rotation state is stored in DB, so fairness survives restarts.
If a mandatory provider is inactive or quota-full, lead is saved as pending allocation with reason.

## Concurrency
Distribution runs inside a DB transaction with atomic quota updates, so 20 simultaneous submissions cannot overflow quota, create duplicates, or partially allocate.

## Webhook Security
POST /api/subscribe creates a pending payment.
POST /api/webhook/payment-success verifies HMAC signature using WEBHOOK_SECRET, checks unique event_id, then resets provider quota to 10. Duplicate or invalid-signature webhooks are rejected. Subscription never activates from frontend alone.

## API
- POST /api/leads – create and distribute a lead
- GET /api/dashboard – providers, quotas and leads
- POST /api/subscribe – start payment
- POST /api/webhook/payment-success – verified payment webhook
