"""HTTP front door: static files, the student's private link, and the staff console.

Standard library only. Run it behind a TLS-terminating proxy (docs/DEPLOY.md). State-changing
requests must be JSON, which browsers don't send across sites without permission, and the staff
cookie is HttpOnly and SameSite=Strict.
"""
from __future__ import annotations

import ipaddress
import json
import mimetypes
import re
import sys
import threading
import time
import traceback
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

from ..api import REASON_CODES, ApiError
from .service import Service

WEB = Path(__file__).resolve().parents[2] / "web"
ROOTS = {"app": WEB / "app", "engine": WEB / "roomverse" / "js"}      # /static/<root>/...
ENGINE_FILES = {"game.js"}
MAX_BODY, BODY_SECONDS = 2_000_000, 15
MAX_CONNECTIONS = 600
PUBLIC = {".html", ".css", ".js", ".json", ".svg", ".png", ".jpg", ".webp", ".ico", ".woff2", ".webmanifest", ".txt"}
CSP = ("default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; "
       "frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("font/woff2", ".woff2")
COOKIE, DEVICE = "trach_staff", "trach_me"


class Limiter:
    """At most ``n`` tries per key in ``window`` seconds. A try counts before it is checked, so a
    burst can't slip through; ``forget`` a key when the try was good."""

    def __init__(self, n: int, window: float = 900, keys: int = 10_000):
        self.n, self.window, self.keys, self.hits, self.lock = n, window, keys, {}, threading.Lock()

    def allow(self, key: str) -> bool:
        with self.lock:
            t = time.monotonic()
            mine = [x for x in self.hits.pop(key, ()) if t - x < self.window]
            ok = len(mine) < self.n
            self.hits[key] = mine + [t] if ok else mine     # re-added last: the dict stays oldest first
            while len(self.hits) > self.keys:
                del self.hits[next(iter(self.hits))]
            return ok

    def forget(self, key: str) -> None:
        with self.lock:
            self.hits.pop(key, None)


def make_handler(svc: Service, base_url: str = "", secure: bool = False):
    per_login, per_address, per_user = Limiter(8), Limiter(60), Limiter(200)

    class Handler(BaseHTTPRequestHandler):
        server_version, sys_version = "Trach", ""
        protocol_version = "HTTP/1.1"
        timeout = 30                        # an idle or stalled connection is dropped

        def log_message(self, *a):          # request lines hold private links: never log them
            pass

        # -------------------------------------------------------- output

        def _send(self, status: int, body: bytes, ctype: str, headers: dict | None = None, cache="no-store"):
            self.send_response(status)
            for k, v in {"Content-Type": ctype, "Content-Length": str(len(body)), "Cache-Control": cache,
                         "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
                         "Content-Security-Policy": CSP, **(headers or {})}.items():
                self.send_header(k, v)
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        def _json(self, status: int, obj, headers=None):
            self._send(status, json.dumps(obj).encode(), "application/json; charset=utf-8", headers)

        def _csv(self, name: str, text: str):
            self._send(200, ("\ufeff" + text).encode(), "text/csv; charset=utf-8",
                       {"Content-Disposition": f'attachment; filename="{name}"'})

        def _file(self, path: Path, cache="no-cache"):
            ctype = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
            if ctype.startswith("text/") or ctype.endswith("javascript"):
                ctype += "; charset=utf-8"
            self._send(200, path.read_bytes(), ctype, cache=cache)

        # -------------------------------------------------------- input

        def _body(self) -> dict:
            size = self.headers.get("Content-Length") or "0"
            if self.headers.get("Transfer-Encoding") or not re.fullmatch(r"[0-9]{1,12}", size):
                self.close_connection = True
                raise ApiError(411, "Send the length of the request")
            n = int(size)
            if n > MAX_BODY:
                self.close_connection = True
                raise ApiError(413, "That's too large to send at once")
            raw, end = b"", time.monotonic() + BODY_SECONDS
            while len(raw) < n:
                part = self.rfile.read1(min(n - len(raw), 65536))
                if not part or time.monotonic() > end:
                    raise TimeoutError("the body didn't arrive in time")
                raw += part
            if (self.headers.get("Content-Type") or "").split(";")[0].strip() != "application/json":
                raise ApiError(415, "Send JSON")
            try:
                data = json.loads(raw or b"{}", parse_constant=_no_constant)
                json.dumps(data, ensure_ascii=False).encode()       # half an emoji can't be stored
            except (ValueError, RecursionError):
                raise ApiError(400, "That request couldn't be read") from None
            if not isinstance(data, dict):
                raise ApiError(400, "That request couldn't be read")
            return data

        def _cookie(self, name: str = COOKIE) -> str:
            c = SimpleCookie()
            try:
                c.load(self.headers.get("Cookie") or "")
            except Exception:  # noqa: BLE001 - a malformed cookie is no cookie
                return ""
            return c[name].value if name in c else ""

        def _address(self) -> str:
            """Who is calling. Behind the TLS proxy that an https base address implies, that is the last
            X-Forwarded-For entry (the one our proxy added), and only when a nearby machine sends it."""
            peer = self.client_address[0]
            try:
                near = ipaddress.ip_address(peer)
                if secure and (near.is_loopback or near.is_private):
                    said = (self.headers.get_all("X-Forwarded-For") or [""])[-1].split(",")[-1].strip()
                    near = ipaddress.ip_address(said) if said else near
                if near.version == 6:           # one home or office has a whole /64
                    near = near.ipv4_mapped or ipaddress.ip_network((near, 64), strict=False)
                return str(near)
            except ValueError:
                return peer

        def _staff(self) -> str:
            user = svc.s.login_user(self._cookie())
            if not user:
                raise ApiError(401, "Please sign in")
            return user

        def _base(self) -> str:
            return base_url.rstrip("/") or f"{'https' if secure else 'http'}://{self.headers.get('Host', 'localhost')}"

        # -------------------------------------------------------- routing

        def _run(self, method: str):
            if method != "POST" and (self.headers.get("Content-Length", "0") != "0" or self.headers.get("Transfer-Encoding")):
                self.close_connection = True        # an unread body must not be taken for the next request
            try:
                try:
                    url = urlparse(self.path)
                    path = unquote(url.path)
                except ValueError:
                    raise ApiError(404, "Not found") from None
                if path.startswith("/api/"):
                    body = self._body() if method == "POST" else {}
                    q = {k: v[0] for k, v in parse_qs(url.query).items()}
                    if path.startswith("/api/s/"):
                        return self._student(method, path[len("/api/s/"):], body)
                    if path.startswith("/api/staff/"):
                        return self._office(method, path[len("/api/staff/"):], body, q)
                    raise ApiError(404, "Not found")
                if method != "GET":
                    self.close_connection = True
                    raise ApiError(405, "Not allowed")
                self._page(path)
            except ApiError as e:
                self._json(e.status, {"error": e.message, **e.extra})
            except (BrokenPipeError, ConnectionResetError, TimeoutError):
                self.close_connection = True
            except Exception:  # noqa: BLE001
                traceback.print_exc(file=sys.stderr)
                with svc.s.lock:
                    svc._hostels.clear()    # reload drafts from storage rather than trust half-done work
                self._json(500, {"error": "Something went wrong on our side. Please try again."})

        def do_GET(self):
            self._run("GET")

        def do_HEAD(self):
            self._run("GET")

        def do_POST(self):
            self._run("POST")

        def _page(self, path: str):
            if path == "/healthz":
                return self._send(200, b"ok", "text/plain")
            if path == "/":
                return self._file(WEB / "app" / "home.html")
            if path == "/try":          # the fictional college has a survey to take; elsewhere, the lamp on the front page
                return self._send(302, b"", "text/plain", {"Location": f"/s/{svc.try_link}" if svc.try_link else "/#try"})
            if re.fullmatch(r"/s/[A-Za-z0-9_-]{10,64}", path):
                return self._file(WEB / "app" / "student.html")
            if path in ("/staff", "/staff/"):
                return self._file(WEB / "app" / "staff.html")
            m = re.fullmatch(r"/static/(app|engine)/(.+)", path)
            if m:
                root = ROOTS[m[1]].resolve()
                try:
                    f = (root / m[2]).resolve()
                    ok = root in f.parents and f.is_file()
                except (ValueError, OSError):       # a NUL byte, an endless name
                    ok = False
                if ok and f.suffix in PUBLIC and (m[1] == "app" or f.name in ENGINE_FILES):
                    return self._file(f, "public, max-age=604800" if f.suffix == ".woff2" else "no-cache")
            raise ApiError(404, "Not found")

        def _student(self, method: str, rest: str, b: dict):
            token, _, action = rest.partition("/")
            if not re.fullmatch(r"[A-Za-z0-9_-]{10,64}", token):
                raise ApiError(404, "Not found")
            keep = lambda key: {"Set-Cookie": f"{DEVICE}={key}; Path=/api/s/{token}; HttpOnly; SameSite=Strict; "  # noqa: E731
                                              f"Max-Age=31536000" + ("; Secure" if secure else "")}
            if (method, action) == ("POST", "unlock"):
                key = svc.unlock(token, b.get("pin"))
                if key is None:
                    raise ApiError(403, "That PIN isn't right")
                return self._json(200, {"ok": True}, keep(key))
            svc.guard(token, self._cookie(DEVICE))
            if (method, action) == ("POST", "consent") and b.get("agree") is True:
                state, key = svc.begin(token, b.get("adult"), b.get("pin"))
                return self._json(200, state, keep(key) if key else None)
            if method == "GET" and action == "":
                return self._json(200, svc.student_state(token))
            routes = {"consent": lambda: svc.consent(token, b.get("agree"), b.get("adult")),
                      "save": lambda: svc.save_progress(token, b), "submit": lambda: svc.submit(token, b),
                      "agree": lambda: svc.agree(token), "checkin": lambda: svc.checkin(token, b),
                      "help": lambda: svc.ask_help(token, b.get("text"), b.get("urgent"))}
            if method != "POST" or action not in routes:
                raise ApiError(404, "Not found")
            self._json(200, routes[action]())

        def _office(self, method: str, action: str, b: dict, q: dict):
            if (method, action) == ("POST", "login"):
                user, pw = str(b.get("username") or "")[:80], str(b.get("password") or "")[:200]
                who, name = self._address(), user.lower()
                # Per person first; the wider two stop one address trying many names, and many
                # addresses trying one name, without letting a stranger easily lock the warden out.
                if not (per_login.allow(f"{who}|{name}") and per_address.allow(who) and per_user.allow(name)):
                    raise ApiError(429, "Too many tries. Wait 15 minutes and try again.")
                sid = svc.s.check_password(user, pw)
                if sid is None:
                    raise ApiError(401, "That username and password don't match")
                per_login.forget(f"{who}|{name}")
                per_address.forget(who)
                per_user.forget(name)
                flags = "; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200" + ("; Secure" if secure else "")
                return self._json(200, {"user": user}, {"Set-Cookie": f"{COOKIE}={svc.s.open_login(sid)}{flags}"})
            who = self._staff()
            num = lambda d, k: self._num(d.get(k))  # noqa: E731
            if method == "GET":
                if action == "links.csv":
                    svc.s.event(who, "export_links")
                    return self._csv("survey-links.csv", svc.links_csv(self._base(), q.get("waiting") == "1"))
                if action == "rooms.csv":
                    return self._csv("rooms.csv", svc.rooms_csv(num(q, "hostel")))
                routes = {"me": lambda: {"user": who, "reasons": REASON_CODES, "base": self._base()},
                          "overview": svc.overview, "events": lambda: svc.events(100),
                          "students": lambda: svc.students(q.get("hostel") and num(q, "hostel"), q.get("stage", ""),
                                                           q.get("q", ""), num(q, "limit") if "limit" in q else 100,
                                                           num(q, "offset") if "offset" in q else 0),
                          "rooms": lambda: svc.room_list(num(q, "hostel")),
                          "draft": lambda: svc.draft(num(q, "hostel")),
                          "room": lambda: svc.room(num(q, "hostel"), q.get("room", "")),
                          "after": lambda: svc.after(num(q, "hostel")), "swaps": lambda: svc.swaps(num(q, "hostel"))}
            else:
                hid = lambda: num(b, "hostel")  # noqa: E731
                routes = {"logout": lambda: (svc.s.close_login(self._cookie()), {"ok": True})[1],
                          "password": lambda: self._password(who, b),
                          "settings": lambda: svc.save_settings(who, b),
                          "students/import": lambda: svc.import_students(who, b.get("text"), str(b.get("hostel") or "")),
                          "students/action": lambda: svc.student_action(who, num(b, "id"), b.get("action")),
                          "rooms/import": lambda: svc.import_rooms(who, hid(), b.get("text")),
                          "rooms/make": lambda: svc.make_rooms(who, hid(), b.get("prefix"), b.get("first"), b.get("count"),
                                                               b.get("beds", 2)),
                          "match": lambda: svc.start_match(who, hid(), bool(b.get("keep"))),
                          "edit/check": lambda: svc.check_edit(hid(), b.get("edit")),
                          "edit/apply": lambda: svc.apply_edit(who, hid(), b.get("edit"), b.get("reason"), b.get("note") or "",
                                                               b.get("version")),
                          "lock": lambda: svc.lock(who, hid(), str(b.get("room")), bool(b.get("locked"))),
                          "approve": lambda: svc.approve(who, hid()), "unapprove": lambda: svc.unapprove(who, hid()),
                          "publish": lambda: svc.publish(who, hid()),
                          "help/done": lambda: svc.help_done(who, num(b, "id")),
                          "rules": lambda: svc.new_rules(who, hid(), str(b.get("room"))),
                          "swaps/apply": lambda: svc.apply_swap(who, hid(), b.get("moves")),
                          "erase": lambda: svc.erase_answers(who, b.get("confirm"))}
            if action not in routes:
                raise ApiError(404, "Not found")
            self._json(200, routes[action]())

        @staticmethod
        def _num(v) -> int:
            try:
                n = int(v)
                if abs(n) < 2**53:
                    return n
            except (TypeError, ValueError, OverflowError):
                pass
            raise ApiError(400, "Something is missing from that request")

        @staticmethod
        def _password(who: str, b: dict) -> dict:
            if not per_login.allow(f"change|{who.lower()}"):
                raise ApiError(429, "Too many tries. Wait 15 minutes and try again.")
            if svc.s.check_password(who, str(b.get("old") or "")[:200]) is None:
                raise ApiError(403, "The current password isn't right")
            if not 10 <= len(str(b.get("new") or "")) <= 200:
                raise ApiError(400, "Use 10 to 200 characters")
            per_login.forget(f"change|{who.lower()}")
            svc.s.set_password(who, str(b["new"]))
            return {"ok": True}

    return Handler


class Server(ThreadingHTTPServer):
    """One thread per connection, up to a limit, so stalled clients can't use up the machine."""
    daemon_threads = True
    request_queue_size = 128

    def __init__(self, *a):
        self._free = threading.Semaphore(MAX_CONNECTIONS)
        super().__init__(*a)

    def process_request(self, request, client_address):
        if not self._free.acquire(blocking=False):
            return self.shutdown_request(request)
        try:
            super().process_request(request, client_address)
        except BaseException:
            self._free.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._free.release()

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):      # a phone that lost its signal
            super().handle_error(request, client_address)


def _no_constant(name: str):
    raise ValueError(f"{name} isn't JSON")


def serve(svc: Service, host: str = "127.0.0.1", port: int = 8000, base_url: str = "", secure: bool = False):
    return Server((host, port), make_handler(svc, base_url, secure))
