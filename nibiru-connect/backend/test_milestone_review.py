"""Synthetic agreement; no Stripe calls, account access or external writes."""
import unittest

from .milestone_review import Projection, ReviewPlan, Stage


def plan(**overrides):
    options = dict(
        dossier={"id": "test", "status": "agreed", "acceptedVersion": 3, "terms": {"feeCents": 10_010}},
        payer="brand", payee="creator", fee_bps=1000,
        stages=(Stage("video", "Accepted edit", 6005), Stage("post", "Published post", 4005)),
    )
    return ReviewPlan.from_agreed(**{**options, **overrides})


class ReviewTests(unittest.TestCase):
    def test_partial_amount_requires_proof_and_two_distinct_votes(self):
        p = plan()
        with self.assertRaises(ValueError):
            p.approve("brand", "video", 0)
        p = p.propose("creator", "video", 0, evidence_ref="clip-v1", cents=3200)
        self.assertEqual(p.projection(), Projection(0, 10010, 0, 0))
        p = p.approve("creator", "video", 1)
        self.assertIs(p.approve("creator", "video", 2), p)
        self.assertEqual(p.projection().approved_cents, 0)
        p = p.approve("brand", "video", 2)
        self.assertEqual(p.projection(), Projection(3200, 6810, 320, 2880))
        with self.assertRaises(ValueError):
            p.propose("creator", "video", 3, evidence_ref="new", cents=5000)

    def test_changed_evidence_or_amount_requires_fresh_votes(self):
        p = plan().propose("creator", "video", 0, evidence_ref="a", cents=6005).approve("creator", "video", 1)
        for ref, amount in (("a", 4800), ("b", 6005)):
            q = p.propose("brand", "video", 2, evidence_ref=ref, cents=amount)
            with self.assertRaises(ValueError):
                q.approve("creator", "video", 2)
            q = q.approve("brand", "video", 3)
            self.assertEqual(q.projection().approved_cents, 0)
            self.assertEqual(q.approve("creator", "video", 4).projection().approved_cents, amount)

    def test_dispute_freezes_every_stage_without_assigning_liability(self):
        p = plan().propose("creator", "post", 0, evidence_ref="ref", cents=4005)
        p = p.approve("brand", "post", 1).approve("creator", "post", 2)
        for actor in ("creator", "brand"):
            frozen = p.freeze(actor, "post", 3, "case")
            self.assertIsNone(frozen.projection())
            self.assertEqual(frozen.reviews, p.reviews)
            with self.assertRaises(ValueError):
                frozen.approve("brand", "post", 4)
            with self.assertRaises(ValueError):
                frozen.propose("creator", "video", 4, evidence_ref="clip", cents=100)

    def test_allocation_rounded_once_independent_of_stage_order(self):
        for order in (("post", "video"), ("video", "post")):
            p = plan()
            for key in order:
                amount = {"post": 4005, "video": 6005}[key]
                p = p.propose("creator", key, p.revision, evidence_ref=key, cents=amount)
                for actor in ("brand", "creator"):
                    p = p.approve(actor, key, p.revision)
            self.assertEqual(p.projection(), Projection(10010, 0, 1001, 9009))

    def test_non_participant_invalid_schedule_and_bounds(self):
        p = plan()
        with self.assertRaises(PermissionError):
            p.freeze("other", "post", 0, "why")
        with self.assertRaises(PermissionError):
            p.approve("other", "post", 0)
        for cents in (0, True, 6006, 1.0, -1):
            with self.assertRaises(ValueError):
                p.propose("creator", "video", 0, evidence_ref="clip", cents=cents)
        for invalid in (dict(fee_bps=True), dict(fee_bps=10000), dict(payee="brand"),
                        dict(stages=(Stage("one", "test", 100),)),
                        dict(stages=(Stage("x", "test", 5005), Stage("x", "other", 5005))),
                        dict(dossier={"status": "draft", "terms": {"feeCents": 10010}})):
            with self.assertRaises(ValueError):
                plan(**invalid)
