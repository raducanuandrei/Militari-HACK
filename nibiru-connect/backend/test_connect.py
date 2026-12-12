import os
import json
import tempfile
import unittest
from unittest.mock import patch
from .connect import identity
import httpx

with patch.dict(os.environ, {"AUTH_DISABLED": "true"}):
    from .main import app

base = "/api/v1/connect"
start = dict(
    role="Brand",
    campaign="draft",
    momentId="m-a-opening-sampling",
    text="Brief",
    sections=[dict(title="Concept", body="Test")],
    brief=dict(
        brandName="Nordic Spark",
        category="functional_beverage",
        budgetEur=5000,
        dateFrom="2027-03-20",
        dateTo="2027-03-22",
        adultOnlyProduct=False,
        rights="paid90",
        wantsExclusivity=True,
    ),
)


class ConnectTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        env = patch.dict(
            os.environ,
            {
                "NIBIRU_OFFERS_DB": tmp.name + "/db",
                "SMTP_HOST": "",
                "CONNECT_DIRECTORY": json.dumps(
                    {"Nordic Spark": "a", "Vlad Noir": "b"}
                ),
            },
        )
        env.start()
        self.addCleanup(env.stop)
        self.client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        )
        self.addAsyncCleanup(self.client.aclose)
        self.user = "a"
        app.dependency_overrides[identity] = lambda: self.user
        self.addCleanup(app.dependency_overrides.clear)

    async def create(self, **kwargs):
        r = await self.client.post(base, json={**start, **kwargs})
        self.assertEqual(r.status_code, 200, r.text)
        self.path = base + "/" + r.json()["id"]
        return r.json()

    async def act(self, kind, code=200, **kwargs):
        r = await self.client.post(
            self.path + "/actions", json=dict(kind=kind, **kwargs)
        )
        self.assertEqual(r.status_code, code, r.text)
        return r.json()

    async def test_persistence(self):
        t = await self.create()
        self.assertEqual(t["id"], (await self.create())["id"])
        self.user = "b"
        self.assertEqual((await self.client.get(base)).json(), [])
        self.user = "a"
        await self.act("message", text="Salut")
        self.user = "b"
        data = (await self.client.get(base)).json()[0]
        self.assertFalse(data["mine"])
        self.assertEqual(data["c"]["text"], "")
        self.assertNotIn("budgetEur", data["c"]["brief"])
        self.assertNotIn("notes", data["c"]["brief"])
        self.assertNotIn("tone", data["c"]["brief"])
        self.assertEqual(data["c"]["proposal"]["sections"], [])
        self.assertEqual(data["log"][0]["text"], "Salut")
        self.assertEqual(data["phase"], "Contacted")
        await self.act("file", 422, file=dict(name="a.exe", body="bad"))

    async def test_permissions(self):
        await self.create()
        self.user = "c"
        self.assertEqual((await self.client.get(base)).json(), [])
        await self.act("message", 404, text="Salut")
        self.assertEqual((await self.client.post(base, json=start)).status_code, 403)
        app.dependency_overrides.clear()
        self.assertEqual((await self.client.get(base)).status_code, 401)

    async def test_revisions(self):
        await self.create()
        v1 = await self.act("offer", target=0)
        await self.act("accept", 409, target=1)
        self.user = "b"
        await self.act("counter", 409, target=1, rights="perpetual")
        v2 = await self.act("counter", target=1, rights="paid30")
        self.assertEqual(v2["phase"], "Counteroffer Received")
        self.assertEqual(v1["log"][0], v2["log"][0])
        self.assertEqual(v2["c"]["proposal"]["price"]["totalEur"], 4050)
        self.user = "a"
        await self.act("accept", 409, target=1)
        self.assertEqual((await self.act("accept", target=2))["phase"], "Accepted")

    async def test_mail(self):
        await self.create(external=True)
        mail = dict(
            recipient="test@example.invalid",
            subject="Test",
            text="Test",
            verified=True,
            confirmed=True,
            attach=True,
            version=0,
        )
        path = self.path + "/email"
        self.assertEqual(
            (
                await self.client.post(path, json={**mail, "confirmed": False})
            ).status_code,
            422,
        )
        self.assertEqual(
            (await self.client.post(path, json=mail)).json()["status"], "mailto"
        )
        with patch("backend.connect.transmit", side_effect=OSError):
            self.assertEqual((await self.client.post(path, json=mail)).status_code, 502)
        self.assertFalse((await self.client.get(base)).json()[0]["log"])

    async def test_meeting_and_read(self):
        await self.create()
        m = dict(
            start="2035-01-01T10:00:00Z",
            minutes=30,
            url="https://example.invalid",
            title="Review",
            notes="",
        )
        await self.act("meeting", 422, meeting={**m, "url": "javascript:alert(0)"})
        await self.act("meeting", meeting=m)
        await self.act("attend", 409, target=0)
        self.user = "b"
        t = await self.act("read", target=1)
        self.assertEqual(t["otherRead"], 1)
        await self.act("attend", target=0)
        await self.act("attend", 409, target=0)

    async def test_no_client_price_or_status(self):
        self.assertEqual(
            (await self.client.post(base, json={**start, "price": 0})).status_code, 422
        )
        self.assertEqual(
            (
                await self.client.post(
                    base, json={**start, "brief": {**start["brief"], "budgetEur": 1}}
                )
            ).status_code,
            409,
        )
        await self.create()
        await self.act("offer", 422, target=0, phase="Accepted")
