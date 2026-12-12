import sqlite3
import unittest
from datetime import datetime, timedelta
from pathlib import Path

from fastapi.testclient import TestClient

import main


class ZoomBackendTestSuite(unittest.TestCase):
    def setUp(self):
        self.orig_db = main.DB
        self.test_db = Path(__file__).with_name(".test_zoom.db")
        for suffix in ("", "-shm", "-wal"):
            self.test_db.with_name(self.test_db.name + suffix).unlink(missing_ok=True)
        main.DB = str(self.test_db)
        main.init_db()
        self.client = TestClient(main.app)

    def tearDown(self):
        main.DB = self.orig_db
        for suffix in ("", "-shm", "-wal"):
            self.test_db.with_name(self.test_db.name + suffix).unlink(missing_ok=True)

    def register_user(self, full_name="Jamie Chen", email="jamie@example.com", password="Password123"):
        return self.client.post(
            "/api/auth/register",
            json={"full_name": full_name, "email": email, "password": password},
        )

    def auth_headers(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    def test_auth_register_duplicate_login_and_protection(self):
        # Protected endpoints reject unauthenticated callers
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)
        self.assertEqual(self.client.get("/api/meetings/upcoming").status_code, 401)
        self.assertEqual(self.client.get("/api/meetings/recent").status_code, 401)
        self.assertEqual(self.client.post("/api/meetings/instant", json={}).status_code, 401)

        # Register new user
        reg = self.register_user()
        self.assertEqual(reg.status_code, 200)
        body = reg.json()
        self.assertIn("access_token", body)
        self.assertEqual(body["user"]["email"], "jamie@example.com")
        self.assertNotIn("password_hash", body["user"])

        # Verify password is stored hashed, never plaintext
        conn = sqlite3.connect(main.DB)
        stored_hash = conn.execute("SELECT password_hash FROM users WHERE email='jamie@example.com'").fetchone()[0]
        conn.close()
        self.assertTrue(stored_hash.startswith("scrypt$"))
        self.assertNotIn("Password123", stored_hash)

        # Duplicate email rejected (case-insensitive)
        dup = self.register_user(email="JAMIE@example.com")
        self.assertEqual(dup.status_code, 409)

        # Login invalid & valid credentials
        bad_login = self.client.post("/api/auth/login", json={"email": "jamie@example.com", "password": "wrong"})
        self.assertEqual(bad_login.status_code, 401)

        good_login = self.client.post("/api/auth/login", json={"email": "jamie@example.com", "password": "Password123"})
        self.assertEqual(good_login.status_code, 200)
        token = good_login.json()["access_token"]

        me = self.client.get("/api/auth/me", headers=self.auth_headers(token))
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["name"], "Jamie Chen")

    def test_demo_account_and_meetings_are_seeded_once(self):
        login = self.client.post("/api/auth/login", json={"email": "demo@zoom.local", "password": "ZoomDemo123"})
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json()["user"]["name"], "Demo User")
        demo_id = login.json()["user"]["id"]
        main.init_db()
        conn = sqlite3.connect(main.DB)
        self.assertEqual(conn.execute("SELECT COUNT(*) FROM users WHERE email='demo@zoom.local'").fetchone()[0], 1)
        self.assertEqual(conn.execute("SELECT COUNT(*) FROM meetings WHERE host_id=?", (demo_id,)).fetchone()[0], 6)
        conn.close()
        headers = self.auth_headers(login.json()["access_token"])
        self.assertEqual(len(self.client.get("/api/meetings/upcoming", headers=headers).json()), 3)
        self.assertGreaterEqual(len(self.client.get("/api/meetings/recent", headers=headers).json()), 3)

    def test_instant_schedule_and_user_isolation(self):
        t1 = self.register_user("Host One", "host1@example.com").json()["access_token"]
        t2 = self.register_user("Host Two", "host2@example.com").json()["access_token"]

        inst = self.client.post("/api/meetings/instant", json={"title": "Quick Sync"}, headers=self.auth_headers(t1))
        self.assertEqual(inst.status_code, 200)
        icode = inst.json()["code"]

        future_dt = (datetime.now() + timedelta(hours=4)).isoformat(timespec="minutes")
        sched = self.client.post(
            "/api/meetings/schedule",
            json={"title": "Design Review", "description": "Specs", "scheduled_at": future_dt, "duration_min": 45},
            headers=self.auth_headers(t1),
        )
        self.assertEqual(sched.status_code, 200)
        scode = sched.json()["code"]

        up1 = self.client.get("/api/meetings/upcoming", headers=self.auth_headers(t1)).json()
        rec1 = self.client.get("/api/meetings/recent", headers=self.auth_headers(t1)).json()
        self.assertIn(scode, {m["code"] for m in up1})
        self.assertIn(icode, {m["code"] for m in rec1})
        self.assertEqual({m["code"] for m in up1} & {m["code"] for m in rec1}, set())

        # Host Two does not see Host One's private dashboard lists
        up2 = self.client.get("/api/meetings/upcoming", headers=self.auth_headers(t2)).json()
        self.assertEqual(up2, [])

    def test_guest_joining_multiple_participants_and_host_end(self):
        host_token = self.register_user("Host User", "host@example.com").json()["access_token"]
        other_token = self.register_user("Other User", "other@example.com").json()["access_token"]

        m = self.client.post(
            "/api/meetings/instant",
            json={"title": "Team Call"},
            headers=self.auth_headers(host_token),
        ).json()
        code = m["code"]

        # Host joins authenticated; guest joins without auth
        j_host = self.client.post(
            f"/api/meetings/{code}/join",
            json={"display_name": "Host User"},
            headers=self.auth_headers(host_token),
        )
        j_guest = self.client.post(
            f"/api/meetings/{code}/join",
            json={"display_name": "Unauthenticated Guest"},
        )
        self.assertEqual(j_host.status_code, 200)
        self.assertEqual(j_guest.status_code, 200)
        self.assertTrue(j_host.json()["is_host"])
        self.assertFalse(j_guest.json()["is_host"])

        parts = self.client.get(f"/api/meetings/{code}/participants").json()
        self.assertEqual(len(parts), 2)
        self.assertTrue(next(p for p in parts if p["id"] == j_host.json()["participant_id"])["is_host"])
        self.assertFalse(next(p for p in parts if p["id"] == j_guest.json()["participant_id"])["is_host"])

        # Guest cannot end meeting (401) and non-host user cannot end meeting (403)
        self.assertEqual(self.client.post(f"/api/meetings/{code}/end").status_code, 401)
        self.assertEqual(
            self.client.post(f"/api/meetings/{code}/end", headers=self.auth_headers(other_token)).status_code,
            403,
        )

        # Guest leaves -> meeting stays live
        guest_pid = j_guest.json()["participant_id"]
        lv = self.client.post(f"/api/participants/{guest_pid}/leave").json()
        self.assertEqual(lv["remaining"], 1)
        self.assertEqual(lv["meeting_status"], "live")

        # Host ends meeting for all
        ended = self.client.post(f"/api/meetings/{code}/end", headers=self.auth_headers(host_token))
        self.assertEqual(ended.status_code, 200)
        self.assertEqual(ended.json()["status"], "ended")

        state = self.client.get(f"/api/meetings/{code}/state").json()
        self.assertEqual(state["meeting"]["status"], "ended")
        self.assertEqual(state["participants"], [])

        # Ended meeting rejects joins
        self.assertEqual(
            self.client.post(f"/api/meetings/{code}/join", json={"display_name": "Late Guest"}).status_code,
            410,
        )

    def test_second_join_with_host_token_is_not_another_host(self):
        host_token = self.register_user("Host User", "duplicate-host@example.com").json()["access_token"]
        meeting = self.client.post("/api/meetings/instant", json={}, headers=self.auth_headers(host_token)).json()
        code = meeting["code"]
        host = self.client.post(f"/api/meetings/{code}/join", json={"display_name": "Host User"}, headers=self.auth_headers(host_token))
        guest = self.client.post(f"/api/meetings/{code}/join", json={"display_name": "Jas"}, headers=self.auth_headers(host_token))
        self.assertTrue(host.json()["is_host"])
        self.assertFalse(guest.json()["is_host"])
        parts = self.client.get(f"/api/meetings/{code}/participants").json()
        self.assertEqual(sum(bool(p["is_host"]) for p in parts), 1)

    def test_invalid_inputs_and_not_found(self):
        token = self.register_user().json()["access_token"]
        self.assertEqual(self.client.get("/api/meetings/123").status_code, 422)
        self.assertEqual(self.client.get("/api/meetings/0000000000").status_code, 404)
        self.assertEqual(
            self.client.post(
                "/api/meetings/schedule",
                json={"title": "   ", "scheduled_at": "2026-12-20T10:00", "duration_min": 30},
                headers=self.auth_headers(token),
            ).status_code,
            422,
        )


if __name__ == "__main__":
    unittest.main()
