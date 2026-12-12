# Private SYNQ accounts, rates and messages

This feature belongs to the authenticated FastAPI host only. The read-only
preview, anonymous users and AUTH_DISABLED mode cannot publish listings or
send internal messages. No local profile or Google result proves ownership.

1. Configure normal signed authentication and a stable, private writable
   NIBIRU_OFFERS_DB on a single persistent host. Keep that file out of Git
   and public assets. The Connect tables are created on the first write.
   Use HTTPS in production; preserve Host and configure the ASGI server to
   accept TLS forwarding only from your trusted proxy. Browser writes must
   include the exact same Origin and application/json.
2. After independently verifying ownership, configure SYNQ_VERIFIED_PARTNERS
   **on the server only**. Shape, with placeholders (not a real assignment):
   `{"<catalog-id>":{"subject":"<verified-auth0-sub>","wikidata":"<Q-number>"}}`.
   The optional Wikidata alias must also be manually verified and unique.
   Catalog IDs come from backend.connect.CATALOG_NAMES. Name matches and
   generic web research never route a message. The default empty map means
   nobody is published. No verified owners are shipped in source.
3. In Profile → Bookings, the assigned member can publish their base fee
   (EUR, optional), details and up to 60 specific available/busy dates.
   Publication opts in to messaging and shares these fields with authenticated
   members. Unlisted dates are unknown, not available. Prices are indications,
   never a confirmed booking; the sender must choose to use a fee in a proposal.
4. Contact → Connect: review the identified profile and draft, then explicitly
   send the plain text inside SYNQ. There is no email, silent fallback, or
   automatic disclosure of the sender's login. Connect → Internal messages
   shows the latest 50 conversations, up to 25 recent messages each. Refresh
   to see replies. Only participants see a thread, not organization coworkers.
5. The existing NIBIRU_CONTRACT_ORGANIZATIONS mapping scopes each subject.
   Changing that subject's organization isolates its old profile and history.
   Unpublishing stops new messages and replies without erasing prior history.
   Reassignment does not transfer listings or messages to the new holder.
   Treat the SQLite file as sensitive; define retention and access controls
   before operating a persistent service. This does not provision live accounts.

Synthetic checks: python -m unittest backend.test_connect and, in apps/web,
npm test -- InternalConnect. These use isolated fixtures, not a live account.
