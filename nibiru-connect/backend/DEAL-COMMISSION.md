# Member deals · offline Stripe Connect test slice

This router is **not registered in the production app**. It does not use subscription billing keys, send messages, initiate refunds or call a real payment network during tests. No production rate is assumed.

Run from nibiru-connect with backend dependencies installed:

    python -m unittest -v backend.test_deal_commission

The fixture creates two members and a third non-member of their conversation. A counteroffer becomes an immutable accepted dossier. This is not a legal signature. The fixture injects Sandbox with separate fake credentials and a server-only binding per dossier (payer, payee, destination account, agreed fee in basis points). The application never infers who pays from who started the conversation.

Routes only in the isolated test app, under /api/v1/partners/connect/test-commissions:

- GET /{thread_id}: participant-only quote. EUR gross comes from the accepted terms. Fee in cents is rounded half-up, deducted from gross before provider costs. No charge record created on read.
- POST /{thread_id}/intent: only the payer can echo viewer, dossierId, acceptedVersion and expectedFeeBps. The server validates these, freezes terms and payment direction, and uses one persisted idempotency key. A missing provider response past 23 hours needs manual reconciliation. The payer receives a test client secret only for an actionable intent.
- POST /webhook: dedicated test-mode platform signature, payment_intent.succeeded and charge.refunded. Event IDs are deduplicated and cumulative refund amounts never regress. Original fee and destination amounts are **not** post-refund balances. Other states are not reconciled by this test harness.

Before any activation: verify Connect account ownership/readiness and payer authorization, agree a real rate and refund policy, integrate payer confirmation, reconcile failures, disputes, charge reversals and fee refunds, and validate against a dedicated Stripe sandbox. Do not mount this implementation for real payments. Destination charges transfer on capture; they are not escrow and do not implement a two-party release. Delayed settlement needs a separate reviewed flow.

Stripe references: [destination charges and refunds](https://docs.stripe.com/connect/destination-charges), [idempotency](https://docs.stripe.com/api/idempotent_requests), [webhook signatures](https://docs.stripe.com/webhooks/signature).
