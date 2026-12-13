"""Offline bilateral review model. No custody, transfer orders, payouts or refund decisions.

Only construct from server-owned terms and authenticated actor IDs. An approved
allocation is a *cumulative projection*, not proof of funding or permission to pay.
"""
from dataclasses import dataclass, replace


def _text(value):
    return type(value) is str and value and value == value.strip()


def _positive(value):
    return type(value) is int and value > 0


@dataclass(frozen=True)
class Stage:
    key: str
    criterion: str
    cap_cents: int


@dataclass(frozen=True)
class _Review:
    stage: Stage
    evidence_ref: str | None = None
    proposed_cents: int | None = None
    votes: frozenset[str] = frozenset()


@dataclass(frozen=True)
class Projection:
    approved_cents: int
    unallocated_cents: int
    platform_cents: int
    partner_cents: int


@dataclass(frozen=True)
class ReviewPlan:
    dossier_id: str
    accepted_version: int
    payer: str
    payee: str
    total_cents: int
    fee_bps: int
    reviews: tuple[_Review, ...]
    revision: int = 0
    dispute: tuple[str, str, str] | None = None  # stage, actor, reason reference

    @classmethod
    def from_agreed(cls, dossier, *, payer, payee, fee_bps, stages):
        """Use a trusted member_deals.dossier_view and separately agreed EUR schedule."""
        total = dossier["terms"]["feeCents"]
        stages = tuple(stages)
        if (dossier["status"] != "agreed" or not _text(dossier["id"])
                or not _positive(dossier["acceptedVersion"]) or not _positive(total)
                or not _text(payer) or not _text(payee) or payer == payee
                or not _positive(fee_bps) or fee_bps >= 10_000):
            raise ValueError("Invalid agreement, parties or rate")
        if (not stages or any(not isinstance(s, Stage) or not _text(s.key)
                              or not _text(s.criterion) or not _positive(s.cap_cents) for s in stages)
                or len({s.key for s in stages}) != len(stages)
                or sum(s.cap_cents for s in stages) != total):
            raise ValueError("Each criterion needs a distinct allocation; total must match dossier")
        return cls(dossier["id"], dossier["acceptedVersion"], payer, payee, total,
                   fee_bps, tuple(_Review(s) for s in stages))

    def _review(self, actor, key, revision):
        if actor not in (self.payer, self.payee):
            raise PermissionError("Not a participant")
        if self.dispute:
            raise ValueError("Frozen for independent review")
        if type(revision) is not int or revision != self.revision:
            raise ValueError("Review has changed")
        for review in self.reviews:
            if review.stage.key == key:
                return review
        raise ValueError("Unknown stage")

    def _update(self, changed):
        reviews = tuple(changed if r.stage.key == changed.stage.key else r for r in self.reviews)
        return replace(self, reviews=reviews, revision=self.revision + 1)

    def propose(self, actor, key, revision, *, evidence_ref, cents):
        """No implied vote; edits to amount or evidence invalidate previous votes."""
        r = self._review(actor, key, revision)
        if len(r.votes) == 2:
            raise ValueError("Approved stage is locked")
        if not _text(evidence_ref) or not _positive(cents) or cents > r.stage.cap_cents:
            raise ValueError("Evidence and an amount within the agreed stage are required")
        if (r.evidence_ref, r.proposed_cents) == (evidence_ref, cents):
            return self
        return self._update(_Review(r.stage, evidence_ref, cents))

    def approve(self, actor, key, revision):
        r = self._review(actor, key, revision)
        if not r.evidence_ref:
            raise ValueError("Evidence required")
        if actor in r.votes:
            return self
        return self._update(replace(r, votes=r.votes | {actor}))

    def freeze(self, actor, key, revision, reason_ref):
        self._review(actor, key, revision)
        if not _text(reason_ref):
            raise ValueError("Dispute reference required")
        return replace(self, dispute=(key, actor, reason_ref), revision=self.revision + 1)

    def projection(self):
        """Cumulative EUR cents before processor fees. None means no decision allowed."""
        if self.dispute:
            return None
        approved = sum(r.proposed_cents for r in self.reviews if len(r.votes) == 2)
        # Round once on the cumulative basis, not separately per tranche.
        fee = (approved * self.fee_bps + 5000) // 10_000
        return Projection(approved, self.total_cents - approved, fee, approved - fee)
