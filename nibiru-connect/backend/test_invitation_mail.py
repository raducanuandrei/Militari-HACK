import os
from unittest.mock import patch

from . import invitation_mail
from .test_private_invites import ORIGIN, RECIPIENT, PrivateInviteTests as InviteFixture


class CatalogDeliveryTests(InviteFixture):
    # Reuse the signed-session fixture, but do not expose the generic draft API.
    def application(self, sender):
        return super().application(sender, catalog_recipient=invitation_mail.catalog_recipient)

    def test_send_then_read_in_same_app_and_guard_72h(self):
        key = "brand-carrefour-romania"
        self.assertIn(key, invitation_mail.CATALOG_IDS)
        path = self.path("/catalog/" + key)
        draft = {"requestId": "catalog-draft-00000001", "language": "en",
                 "expectedRecipient": RECIPIENT,
                 "proposal": {"subject": "Project A", "message": "Proposal details stay inside SYNQ."}}
        self.assertFalse(self.owner.get(path + "/status").json()["available"])
        with patch.dict(os.environ, {"SYNQ_INVITE_OPERATOR_SUBJECT": "sender",
                        "SYNQ_INVITE_APPROVED_RECIPIENTS": '{"' + key + '":"' + RECIPIENT + '"}'}):
            self.assertFalse(self.other.get(path + "/status").json()["available"])
            self.assertEqual(self.owner.get(path + "/status").json()["recipient"], RECIPIENT)
            self.assertEqual(self.owner.post(self.path("/draft"), json=draft).status_code, 405)
            self.assertEqual(self.owner.post(path + "/draft", json={**draft, "expectedRecipient": "other@example.test"}).status_code, 409)
            created = self.owner.post(path + "/draft", json=draft)
            self.assertEqual(created.status_code, 200, created.text)
            item = created.json()
            self.assertEqual(self.sender.messages, [])
            send = path + "/" + item["id"] + "/confirm"
            self.assertEqual(self.owner.post(send, json={"confirm": False}).status_code, 409)
            self.assertEqual(self.owner.post(send, json={"confirm": True}).json()["status"], "sent")
            self.assertEqual(self.owner.post(send, json={"confirm": True}).json()["status"], "sent")
            self.assertEqual(len(self.sender.messages), 1)
            message = self.sender.messages[0]
            self.assertNotIn("Project A", str(message))
            self.assertNotIn("Proposal details", str(message))
            self.assertTrue(message["url"].startswith(ORIGIN + "/#invite/"))
            data = {"token": message["url"].rsplit("/", 1)[-1], "confirm": True}
            self.assertEqual(self.other.post(self.path("/claim"), json=data).status_code, 404)
            self.assertEqual(self.recipient.post(self.path("/claim"), json=data).json()["terms"], draft["proposal"])
            self.assertEqual(self.recipient.get(self.path("/" + item["id"])).json()["terms"], draft["proposal"])
            self.assertEqual(self.other.get(self.path("/" + item["id"])).status_code, 404)
            again = self.owner.post(path + "/draft", json={**draft, "requestId": "catalog-draft-00000002"}).json()
            self.assertIn("retryAt", again)
            self.assertFalse(again["canSend"])
            self.assertEqual(self.owner.post(path + "/" + again["id"] + "/confirm", json={"confirm": True}).status_code, 429)
            self.assertEqual(len(self.sender.messages), 1)


# Run only the catalog test in this subclass. The original fixture suite tests
# the unmounted generic routes and is collected separately in its own module.
for _name in dir(InviteFixture):
    if _name.startswith("test_"):
        setattr(CatalogDeliveryTests, _name, None)
del InviteFixture


def _adapter_test():
    from unittest import TestCase
    import httpx

    class AdapterTests(TestCase):
        @patch.dict(os.environ, {"SYNQ_INVITE_MAIL_MODE": "resend-pilot",
                                 "SYNQ_INVITE_RESEND_KEY": "re_fixture_test",
                                 "SYNQ_INVITE_FROM": "invite@example.test",
                                 "SYNQ_INVITE_ORIGIN": ORIGIN}, clear=True)
        @patch.object(invitation_mail.httpx, "Client")
        def test_provider_payload_has_no_proposal_and_no_redirects(self, client):
            post = client.return_value.__enter__.return_value.post
            post.return_value = httpx.Response(200, json={"id": "test-provider-id"})
            sender = invitation_mail.ResendSender()
            url = ORIGIN + "/#invite/" + "a" * 43
            self.assertTrue(sender.deliver(idempotency_key="test-id", recipient=RECIPIENT, subject="Notice",
                                           message="Open in SYNQ.", url=url))
            self.assertEqual(post.call_args.args, ("https://api.resend.com/emails",))
            self.assertEqual(post.call_args.kwargs["headers"]["Idempotency-Key"], "synq-invite/test-id")
            self.assertFalse(client.call_args.kwargs["follow_redirects"])
            self.assertFalse(client.call_args.kwargs["trust_env"])
            self.assertEqual(post.call_args.kwargs["json"], {
                "from": "SYNQ <invite@example.test>", "to": [RECIPIENT], "subject": "Notice",
                "text": "Open in SYNQ.\n\n" + url,
            })
            self.assertEqual(post.call_count, 1)
    return AdapterTests


AdapterTests = _adapter_test()
