# Brand review · offline advisory

`conflict_review.review` is a pure check for an authorized human reviewer.
It is **not mounted**. No scraping, conclusions about reputation, contact,
signature, payment, deal approval or automatic rejection. Run from
`nibiru-connect/`: `python -m unittest backend.test_conflict_review`.

## What goes in

- One proposed scope and a tuple of existing category-exclusivity clauses
  from a single authorized review snapshot. Check each direction separately:
  the bound party is the one restricted from working for a different beneficiary.
  Example: a creator bound to Brand A is proposed for Brand B.
- Use server-assigned positive integer keys for canonical parties, one atomic
  category and one atomic territory. Use inclusive calendar days in the agreed
  calendar, not timestamps. A shared last/first day counts. No fuzzy matches.
  Split broad scopes into reviewed atoms before comparison. Do not equate
  different labels or compare a region key with a country key. Leave
  `verified=False` for suspected matches, ambiguous exceptions, inferred dates,
  unresolved entities or terms that cannot be represented exactly.
- `signed=True` and `active=True` are independent, documented facts about
  the existing restriction. An accepted offer, exported draft, usage-rights
  record, profile, free-text exclusivity field or an archived dossier does not
  prove either status. Only a verified, signed, explicitly inactive restriction
  is disregarded as inactive. Changes in status during the proposed window
  require a reviewed date split or an unknown status.
- References are **report-local** positive ordinals: one immutable source
  version and one clause within it. Never pass a database key, customer name,
  URL, document title, clause body or party identifier as a reference.
  Duplicate pairs in one pass require reconciliation. Only mark an inventory
  complete after verifying coverage, amendments and permissions.

## What comes out

The private reviewer sees separate notices, e.g. **Document 3 · Clause 5 ·
Scope overlap · Check exceptions with a reviewer**. This only means the same
bound party, a different beneficiary, equal category and territory, and
intersecting dates. Missing, invalid or unsigned evidence needs review even
when another clause does match. An empty inventory is unknown. A negative
finding refers only to the supplied exact scope, never general clearance.

Interest disclosures are **separate**. A declared interest goes to an
independent reviewer even with no overlap. Use `False` only for explicit
negative declarations by all required participants. Missing or suspected
information requires disclosures, not an allegation. Neither finding overrides
the other.

A future adapter must bind the snapshot to the authenticated reviewer,
organization and exact proposal version; authorize each source lookup again;
keep references, reports and underlying records out of shared chats, exports,
analytics and public profiles. Never accept verification flags from a client.
