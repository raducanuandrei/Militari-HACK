# Private member deals

This same-origin API uses the authenticated session attached to the Radu web runtime. It is not enabled for anonymous or demo sessions. A member must opt in separately from their private account profile; only the chosen public alias, role, service and EUR tariff are searchable. Being listed does not mean independently verified, booked or available.

Base: `/api/v1/partners/connect`

| Endpoint | Purpose |
| --- | --- |
| `POST /members` | Publish an opted-in alias. `member` accepts `{name, role, service?, feeCents?}`. A null member withdraws. Send a null fee or empty service to clear that field. |
| `POST /members/search` | Find active aliases by name and optional role. |
| `POST /messages` and `GET /inbox` | Use the existing private conversation. Only the two authenticated participants can open it. |
| `GET /deals/{threadId}` | Immutable offer versions and the accepted version/dossier ID. |
| `POST /deals/{threadId}` | Add an offer version or accept the latest version from the other participant. |
| `GET /deals/{threadId}/dossier` | Read the agreed snapshot with its exact terms, acceptance time and version. Returns 404 before agreement. |
| `GET /dossiers` | Recent agreed deals visible to the authenticated participant only. |

A proposal accepts `{ viewer, revision, requestId, action: "propose", expectedVersion, terms }`. The first expected version is 0. Terms are integer `feeCents` in EUR, `service`, `deliverables`, an ISO calendar date `deadline`, `rights` and `exclusivity`. Only these last six fields are shared. Internal budgets, raw drafts, private account data and unsolicited invoice metadata are not terms. To accept, send action `"accept"` with the latest exact version and no terms. Send a unique request ID per user action; repeat the same request ID and payload to safely retry. On conflict, refresh and ask the user to review.

The dossier is an **agreed-terms snapshot, not an executed contract, invoice or paid settlement**. No payment or Gmail action is launched from it. Both parties can reopen agreed terms; withdrawal blocks new offers or acceptances, without deleting history from their existing thread.

The member runtime, Radu's legacy catalog Connect routes, profiles, offers and dossiers use the same SQLite path (`NIBIRU_OFFERS_DB`, then an explicitly configured legacy `CONNECT_DB`). Set one persistent private path. When both paths were previously in use, back up and plan a one-time migration; the app never silently combines them. The legacy recipient projection does not include the originator's budget cap, private draft or private brief notes. Use the private member flow for new two-account deals rather than catalog demo simulations.

Focused regression: `python -m unittest backend.test_member_deals backend.test_member_connect backend.test_account_profile` from `nibiru-connect/`. Radu's legacy tests also need `npm run connect` from `apps/web/`.
