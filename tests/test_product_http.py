"""The HTTP front door: who gets in, what is refused, and that nothing falls over."""
import http.client
import json
import socket
import threading

import pytest

from trach.product import http as web
from trach.product.service import Service

from .test_product_flow import college, token
from .test_product_privacy import assert_nothing_private, keys

J = {"Content-Type": "application/json"}


class Site:
    def __init__(self, svc, secure=False):
        svc.s.set_password("warden", "a-long-password")
        self.svc = svc
        self.srv = web.serve(svc, port=0, secure=secure)
        self.port = self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, kwargs={"poll_interval": .02}, daemon=True).start()

    def raw(self, method, path, body=None, headers=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
        try:
            c.request(method, path, body, headers or {})
            r = c.getresponse()
            return r, r.read()
        finally:
            c.close()

    def post(self, path, body=None, cookie="", **headers):
        r, b = self.raw("POST", path, json.dumps(body or {}), J | {"Cookie": cookie} | headers)
        self.cookie = r.getheader("Set-Cookie") or ""
        return r.status, json.loads(b)

    def get(self, path, cookie=""):
        r, b = self.raw("GET", path, headers={"Cookie": cookie})
        return r.status, json.loads(b) if "json" in r.getheader("Content-Type") else b

    def login(self, **headers):
        s, _ = self.post("/api/staff/login", {"username": "warden", "password": "a-long-password"}, **headers)
        return self.cookie.split(";")[0] if s == 200 else s

    def send(self, data: bytes) -> bytes:
        """Raw bytes on one connection; everything that comes back until it closes."""
        with socket.create_connection(("127.0.0.1", self.port), timeout=5) as s:
            s.sendall(data)
            s.shutdown(socket.SHUT_WR)
            out = b""
            while part := s.recv(65536):
                out += part
            return out


@pytest.fixture()
def site():
    s = Site(college(6, answered=4))
    yield s
    s.srv.shutdown()
    s.srv.server_close()


STAFF_GETS = ("me", "overview", "events", "students", "rooms?hostel=1", "draft?hostel=1", "room?hostel=1&room=A-101", "after?hostel=1",
              "swaps?hostel=1", "links.csv", "rooms.csv?hostel=1")
STAFF_POSTS = ("password", "settings", "students/import", "students/action", "rooms/import", "rooms/make", "match", "edit/check",
               "edit/apply", "lock", "approve", "unapprove", "publish", "help/done", "rules", "swaps/apply", "erase", "logout")


def test_every_staff_route_needs_a_login(site):
    for p in STAFF_GETS:
        assert site.get("/api/staff/" + p)[0] == 401, p
        assert site.get("/api/staff/" + p, "trach_staff=guess")[0] == 401, p
    for p in STAFF_POSTS:
        assert site.post("/api/staff/" + p, {"confirm": "ERASE", "hostel": 1})[0] == 401, p


def test_every_staff_answer_over_http_is_free_of_student_answers(site):
    c = site.login()
    site.svc.match("w", 1)
    for stage in ("draft", "published"):
        for p in STAFF_GETS:
            status, body = site.get("/api/staff/" + p, c)
            assert status == 200 or (stage, p[:5]) == ("draft", "swaps"), (p, body)
            if isinstance(body, dict):
                assert_nothing_private({p: body})
            else:
                assert b"behaviour" not in body and b"#" not in body
        if stage == "draft":
            assert site.post("/api/staff/approve", {"hostel": 1}, c)[0] == 200
            assert site.post("/api/staff/publish", {"hostel": 1}, c)[0] == 200


def test_the_staff_cookie_is_hidden_from_scripts_and_ends_at_logout(site):
    c = site.login()
    assert "HttpOnly" in site.cookie and "SameSite=Strict" in site.cookie and "Secure" not in site.cookie
    assert site.get("/api/staff/me", c)[0] == 200
    assert site.get("/api/staff/me", "junk; =;" + c)[0] in (200, 401)
    site.post("/api/staff/logout", {}, c)
    assert site.get("/api/staff/me", c)[0] == 401


def test_a_new_password_signs_everyone_out(site):
    c, other = site.login(), site.login()
    p = "/api/staff/password"
    assert site.post(p, {"old": "wrong", "new": "another-long-one"}, c)[0] == 403
    assert site.post(p, {"old": "a-long-password", "new": "short"}, c)[0] == 400
    assert site.post(p, {"old": "a-long-password", "new": "x" * 201}, c)[0] == 400
    assert site.post(p, {"old": "a-long-password", "new": "another-long-one"}, c)[0] == 200
    assert site.get("/api/staff/me", other)[0] == 401
    assert site.post("/api/staff/login", {"username": "WARDEN", "password": "another-long-one"})[0] == 200


def test_requests_a_foreign_page_could_send_are_refused(site):
    c = site.login()
    for ctype in ("text/plain", "application/x-www-form-urlencoded", "multipart/form-data", ""):
        r, _ = site.raw("POST", "/api/staff/erase", '{"confirm":"ERASE"}', {"Content-Type": ctype, "Cookie": c})
        assert r.status == 415
    r, _ = site.raw("GET", "/staff")
    assert "frame-ancestors 'none'" in r.getheader("Content-Security-Policy") and r.getheader("Referrer-Policy") == "no-referrer"
    assert site.svc.overview()["hostels"][0]["submitted"] == 4


def test_files_outside_the_app_are_not_served(site):
    for p in ("/static/app/../../CLAUDE.md", "/static/app/%2e%2e/%2e%2e/CLAUDE.md", "/static/app//etc/passwd", "/static/app/tools/gen_data.py",
              "/static/engine/scene.js", "/static/app/%00", "/static/app/" + "a" * 5000, "/static/app/", "/static/other/x", "/trach.db",
              "/s/../staff", "//[", "/static/app/..%5c..%5cCLAUDE.md"):
        assert site.raw("GET", p)[0].status == 404, p
    assert site.raw("GET", "/static/app/shared/label.css")[0].status == 200
    assert site.raw("GET", "/static/engine/game.js")[0].status == 200


def test_the_front_page_loads_everything_it_names_and_try_always_leads_somewhere(site):
    import re
    status, page = site.get("/")
    files = re.findall(r'(?:src|href)="(/static/[^"]+)"', page.decode())
    assert status == 200 and len(files) > 6
    for f in files:
        assert site.get(f)[0] == 200, f
    for ref in re.findall(r"url\((fonts/[^)]+)\)", site.get("/static/app/shared/label.css")[1].decode()):
        r, _ = site.raw("GET", "/static/app/shared/" + ref)
        assert r.status == 200 and r.getheader("Content-Type") == "font/woff2"
    assert site.raw("GET", "/try")[0].getheader("Location") == "/#try"
    site.svc.try_link = token(site.svc, 5)
    assert site.raw("GET", "/try")[0].getheader("Location") == f"/s/{site.svc.try_link}"


def test_unreadable_requests_get_a_plain_refusal(site):
    c = site.login()
    for body in (b"{", b"[]", b"1", b'{"a": NaN}', b'{"a": Infinity}', b"[" * 100_000, b'{"text": "\\ud83d"}', b"\xff\xfe"):
        r, b = site.raw("POST", "/api/staff/settings", body, J | {"Cookie": c})
        assert r.status == 400, (body[:20], b)
    for path, body in (("students/action", {"id": 10**400}), ("students/action", {"id": [1]}), ("match", {}), ("lock", {"hostel": 1, "room": ["x"]}),
                       ("edit/check", {"hostel": 1, "edit": ["move", 1, {}]}), ("edit/apply", {"hostel": 1, "edit": ["swap", 1, 2], "reason": ["x"]}),
                       ("rooms/make", {"hostel": 1, "first": "1", "count": 5}), ("rules", {"hostel": 1, "room": {}}), ("nope", {}),
                       ("swaps/apply", {"hostel": 1, "moves": [{"roll": []}]}), ("students/import", {"text": 5})):
        status, b = site.post("/api/staff/" + path, body, c)
        assert 400 <= status < 500, (path, b)
    for q in ("students?limit=x", "students?hostel=99999999999999999999", "draft", "draft?hostel=77", "room?hostel=1", "x"):
        assert 400 <= site.get("/api/staff/" + q, c)[0] < 500, q
    assert site.get("/api/staff/students?q=" + "%25" * 9000, c)[0] == 200


def test_too_big_and_unmeasured_bodies_are_not_read(site):
    head = "POST /api/staff/login HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\n"
    assert b" 413 " in site.send((head + "Content-Length: 99999999\r\n\r\n").encode())
    for bad in ("Transfer-Encoding: chunked", "Content-Length: -1", "Content-Length: 1_0", "Content-Length: x"):
        assert b" 411 " in site.send((head + bad + "\r\n\r\n").encode()), bad


def test_an_unread_body_is_never_taken_for_the_next_request(site):
    inner = "GET /healthz HTTP/1.1\r\nHost: x\r\n\r\n"
    for first in ("GET /healthz", "POST /staff", "GET /api/staff/me"):
        for how in (f"Content-Length: {len(inner)}", "Transfer-Encoding: chunked"):
            out = site.send(f"{first} HTTP/1.1\r\nHost: x\r\n{how}\r\n\r\n{inner}".encode())
            assert out.count(b"HTTP/1.1 ") == 1, (first, how)


def test_a_stalled_body_is_dropped(site, monkeypatch):
    monkeypatch.setattr(web, "BODY_SECONDS", 0)
    assert site.send(b"POST /api/staff/login HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 50\r\n\r\n{") == b""


def test_connections_are_limited_and_given_back(monkeypatch):
    monkeypatch.setattr(web, "MAX_CONNECTIONS", 2)
    s = Site(college(2, answered=0))
    held = [socket.create_connection(("127.0.0.1", s.port)) for _ in range(2)]
    try:
        import time
        time.sleep(.2)
        with pytest.raises((ConnectionError, http.client.HTTPException)):
            s.raw("GET", "/healthz")
        [h.close() for h in held]
        time.sleep(.2)
        for _ in range(5):
            assert s.raw("GET", "/healthz")[0].status == 200
            time.sleep(.02)
    finally:
        s.srv.shutdown(), s.srv.server_close()


def test_password_guessing_is_stopped_even_in_a_burst(site):
    got = []

    def go():
        got.append(site.raw("POST", "/api/staff/login", json.dumps({"username": "warden", "password": "guess"}), J)[0].status)
    ts = [threading.Thread(target=go) for _ in range(20)]
    [t.start() for t in ts], [t.join() for t in ts]
    assert got.count(401) == 8 and got.count(429) == 12
    assert site.login() == 429


def test_behind_a_proxy_one_stranger_does_not_lock_the_warden_out():
    s = Site(college(2, answered=0), secure=True)
    try:
        bad = {"username": "warden", "password": "guess"}
        for k in range(9):              # a made-up first entry doesn't help: the proxy's own is the last
            status, _ = s.post("/api/staff/login", bad, **{"X-Forwarded-For": f"10.9.9.{k}, 203.0.113.7"})
        assert status == 429
        assert s.login(**{"X-Forwarded-For": "198.51.100.4"}).startswith("trach_staff=") and "; Secure" in s.cookie
    finally:
        s.srv.shutdown(), s.srv.server_close()


def test_without_a_proxy_the_forwarded_header_is_ignored(site):
    for k in range(9):
        status, _ = site.post("/api/staff/login", {"username": "warden", "password": "x"}, **{"X-Forwarded-For": f"203.0.113.{k}"})
    assert status == 429


def test_the_limiter_forgets_and_stays_small():
    lim = web.Limiter(2, window=900, keys=50)
    assert [lim.allow("a") for _ in range(3)] == [True, True, False]
    lim.forget("a")
    assert lim.allow("a")
    [lim.allow(str(k)) for k in range(500)]
    assert len(lim.hits) <= 50


def test_a_student_link_from_first_tap_to_another_phone(site):
    t = token(site.svc, 5)
    me = "/api/s/" + t
    assert site.get(me)[1]["stage"] == "invited"
    assert site.post(me + "/save", {"answers": []})[0] == 409
    assert site.post(me + "/consent", {"agree": True, "adult": True})[0] == 400, "a PIN comes with agreeing"
    assert site.get(me)[1]["stage"] == "invited"
    assert site.post(me + "/consent", {"agree": True, "adult": True, "pin": "4821"})[0] == 200
    phone = site.cookie.split(";")[0]
    assert f"Path=/api/s/{t}" in site.cookie and "HttpOnly" in site.cookie and "SameSite=Strict" in site.cookie
    status, body = site.get(me)
    assert status == 401 and body["pin"] and "report" not in keys(body)
    for p in ("/save", "/submit", "/agree", "/checkin", "/help", "/consent"):
        assert site.post(me + p, {"agree": True, "adult": True, "pin": "1111", "text": "x"})[0] == 401, p
    assert site.post(me + "/save", {"answers": []}, phone)[0] == 200
    assert site.post(me + "/unlock", {"pin": "0000"})[0] == 403
    assert site.post(me + "/unlock", {"pin": "4821"})[0] == 200
    assert site.get(me, site.cookie.split(";")[0])[0] == 200
    other = "/api/s/" + token(site.svc, 6)
    site.post(other + "/consent", {"agree": True, "adult": True, "pin": "4821"})
    assert site.get(other, phone)[0] == 401, "one student's key doesn't open another's link"


def test_pin_guessing_in_a_burst_gets_five_tries(site):
    me = "/api/s/" + token(site.svc, 5)
    site.post(me + "/consent", {"agree": True, "adult": True, "pin": "4821"})
    got = []

    def go():
        got.append(site.raw("POST", me + "/unlock", '{"pin":"0000"}', J)[0].status)
    ts = [threading.Thread(target=go) for _ in range(16)]
    [x.start() for x in ts], [x.join() for x in ts]
    assert got.count(403) == 5 and got.count(429) == 11


def test_unknown_links_say_so(site):
    for p in ("/api/s/", "/api/s/short", "/api/s/" + "x" * 22, "/api/s/a%2Fb", "/api/other"):
        assert site.get(p)[0] == 404, p


def test_a_crash_says_nothing_about_why(site, monkeypatch, capsys):
    c = site.login()
    monkeypatch.setattr(Service, "overview", lambda self: 1 / 0)
    status, body = site.get("/api/staff/overview", c)
    assert status == 500 and "ZeroDivision" not in json.dumps(body) and "ZeroDivision" in capsys.readouterr().err
