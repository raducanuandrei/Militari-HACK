"""Synthetic, offline, canonical IDs only."""
from dataclasses import asdict, replace
from datetime import date, datetime
import unittest

from .conflict_review import Notice, Restriction, Scope, review


PROPOSAL = Scope(89001, 89002, 12, 41, date(2027, 4, 10), date(2027, 4, 20), verified=True)
PRIOR = Restriction(replace(PROPOSAL, beneficiary=89003), 3, 5, signed=True, active=True)


def check(*rows, proposal=PROPOSAL, **kwargs):
    return review(proposal, rows, inventory_complete=True, **kwargs)


class ConflictReviewTests(unittest.TestCase):
    def test_exact_intersection_returns_only_private_reference_and_next_step(self):
        expect = (Notice("scope_overlap", "review_clause_and_exceptions", 3, 5),)
        self.assertEqual(check(PRIOR).exclusivity, expect)
        for day in (PROPOSAL.first_day, PROPOSAL.last_day):
            scope = replace(PRIOR.scope, first_day=day, last_day=day)
            self.assertEqual(check(replace(PRIOR, scope=scope)).exclusivity, expect)
        # Neither the bound party nor either beneficiary is included.
        output = str(asdict(check(PRIOR)))
        for party in ("89001", "89002", "89003"):
            self.assertNotIn(party, output)

    def test_each_dimension_and_signed_inactive_clause(self):
        for delta in (dict(bound_party=777), dict(beneficiary=PROPOSAL.beneficiary),
                      dict(category=13), dict(territory=42),
                      dict(first_day=date(2027, 4, 1), last_day=date(2027, 4, 9)),
                      dict(first_day=date(2027, 4, 21), last_day=date(2027, 4, 22))):
            with self.subTest(delta=delta):
                row = replace(PRIOR, scope=replace(PRIOR.scope, **delta))
                self.assertEqual(check(row).exclusivity[0].finding, "no_overlap_in_supplied_scope")
        self.assertEqual(check(replace(PRIOR, active=False)).exclusivity[0].finding,
                         "no_overlap_in_supplied_scope")

    def test_unknown_scope_never_matches_or_clears_either_side(self):
        for delta in (dict(bound_party=None), dict(beneficiary=True), dict(category="drinks"),
                      dict(territory=-1), dict(first_day=None), dict(last_day=datetime(2027, 4, 20)),
                      dict(first_day=date(2027, 5, 1)), dict(beneficiary=PROPOSAL.bound_party),
                      dict(verified=False), dict(verified="suspected")):
            with self.subTest(delta=delta):
                row = replace(PRIOR, scope=replace(PRIOR.scope, **delta))
                self.assertEqual(check(row).exclusivity, (Notice("needs_review", "verify_restriction_scope", 3, 5),))
                result = check(PRIOR, proposal=replace(PROPOSAL, **delta))
                self.assertEqual(result.exclusivity, (Notice("needs_review", "verify_proposal_scope"),))

    def test_ambiguous_evidence_is_never_an_active_restriction(self):
        for delta in (dict(signed=None), dict(signed=False), dict(signed="agreed"),
                      dict(active=None), dict(active=1), dict(scope=None),
                      dict(clause_ref=None), dict(source_ref=0)):
            with self.subTest(delta=delta):
                self.assertEqual(check(replace(PRIOR, **delta)).exclusivity[0].finding, "needs_review")
        result = check(PRIOR, replace(PRIOR, active=False))
        self.assertEqual(result.exclusivity, (Notice("needs_review", "verify_clause_reference", 3, 5),))

    def test_raw_deals_bad_references_and_missing_inventory_do_not_leak_or_clear(self):
        raw = {"status": "agreed", "terms": {"exclusivity": "private text"}}
        for row in (raw, None, replace(PRIOR, source_ref="secret name"),
                    replace(PRIOR, clause_ref="private text")):
            self.assertEqual(check(row).exclusivity, (Notice("needs_review", "verify_clause_reference"),))
        for rows in (None, (), raw):
            result = review(PROPOSAL, rows, inventory_complete=True)
            self.assertEqual(result.exclusivity, (Notice("needs_review", "verify_inventory"),))

    def test_incomplete_coverage_keeps_evidence_and_unknowns_separate(self):
        result = review(PROPOSAL, (PRIOR, replace(PRIOR, source_ref=4, signed=False)))
        self.assertEqual(result.exclusivity, (
            Notice("needs_review", "verify_inventory"),
            Notice("scope_overlap", "review_clause_and_exceptions", 3, 5),
            Notice("needs_review", "verify_signature_and_status", 4, 5),
        ))

    def test_disclosure_is_independent_not_a_conflict_verdict(self):
        for row in (PRIOR, replace(PRIOR, active=False), replace(PRIOR, signed=False)):
            baseline = check(row)
            for declaration, expected in (
                (True, Notice("interest_declared", "independent_review")),
                (False, Notice("none_declared", "recheck_if_changed")),
                ("suspected", Notice("disclosure_unknown", "request_disclosures")),
                (None, Notice("disclosure_unknown", "request_disclosures")),
            ):
                result = check(row, interest_declared=declaration)
                self.assertEqual(result.interest, expected)
                self.assertEqual(result.exclusivity, baseline.exclusivity)
