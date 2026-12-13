"""Offline advisory for a single proposed category and territory. No legal verdict.

Only use server-normalized, authorized records. See CONFLICT-REVIEW.md for the
input contract, scope of matching and privacy boundary. No I/O or app routes.
"""
from collections import Counter
from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class Scope:
    bound_party: int | None
    beneficiary: int | None
    category: int | None
    territory: int | None
    first_day: date | None
    last_day: date | None
    verified: bool = False


@dataclass(frozen=True)
class Restriction:
    scope: Scope | None
    source_ref: int | None  # report-local version reference, never a document name
    clause_ref: int | None
    signed: bool | None = None
    active: bool | None = None


@dataclass(frozen=True)
class Notice:
    finding: str
    next_step: str
    source_ref: int | None = None
    clause_ref: int | None = None


@dataclass(frozen=True)
class Review:
    exclusivity: tuple[Notice, ...]
    interest: Notice


def _id(value):
    return type(value) is int and value > 0


def _known(scope):
    return (type(scope) is Scope and scope.verified is True
            and all(_id(x) for x in (scope.bound_party, scope.beneficiary, scope.category, scope.territory))
            and scope.bound_party != scope.beneficiary
            and type(scope.first_day) is date and type(scope.last_day) is date
            and scope.first_day <= scope.last_day)


def _overlaps(a, b):
    return (a.bound_party == b.bound_party and a.beneficiary != b.beneficiary
            and a.category == b.category and a.territory == b.territory
            and a.first_day <= b.last_day and b.first_day <= a.last_day)


def _reference(row):
    if type(row) is Restriction and _id(row.source_ref) and _id(row.clause_ref):
        return row.source_ref, row.clause_ref
    return None, None


def review(proposal: Scope | None, restrictions: tuple[Restriction, ...] | None, *,
           inventory_complete: bool = False, interest_declared: bool | None = None) -> Review:
    """Report exact overlaps and unknowns independently; never authorize or reject a deal."""
    interest = Notice("disclosure_unknown", "request_disclosures")
    if interest_declared is True:
        interest = Notice("interest_declared", "independent_review")
    elif interest_declared is False:
        interest = Notice("none_declared", "recheck_if_changed")

    if not _known(proposal):
        return Review((Notice("needs_review", "verify_proposal_scope"),), interest)

    notices = []
    rows = restrictions if type(restrictions) is tuple else ()
    if not rows or inventory_complete is not True:
        notices.append(Notice("needs_review", "verify_inventory"))

    # Conflicting snapshots for one clause cannot be resolved by input order.
    counts = Counter(map(_reference, rows))
    for row in rows:
        ref = _reference(row)
        if not ref[0] or counts[ref] != 1:
            notices.append(Notice("needs_review", "verify_clause_reference", *ref))
        elif row.signed is not True or type(row.active) is not bool:
            notices.append(Notice("needs_review", "verify_signature_and_status", *ref))
        elif not _known(row.scope):
            notices.append(Notice("needs_review", "verify_restriction_scope", *ref))
        elif row.active and _overlaps(proposal, row.scope):
            notices.append(Notice("scope_overlap", "review_clause_and_exceptions", *ref))

    if not notices:
        notices.append(Notice("no_overlap_in_supplied_scope", "recheck_if_changed"))
    return Review(tuple(dict.fromkeys(notices)), interest)
