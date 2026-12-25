"""Run the product. See docs/DEPLOY.md."""
from __future__ import annotations

import argparse
import os
import secrets
import sys

from .http import serve
from .service import Service
from .store import Store


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="python -m trach.product", description=__doc__)
    ap.add_argument("--db", default="trach.db", help="SQLite file (created if missing)")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", 8000)))
    ap.add_argument("--base-url", default=os.environ.get("TRACH_BASE_URL", ""),
                    help="public address used in survey links, e.g. https://rooms.college.edu")
    ap.add_argument("--set-password", metavar="USERNAME",
                    help="create a staff login or reset it (reads TRACH_PASSWORD, or prints a new one), then exit")
    ap.add_argument("--demo", action="store_true", help="1,000 fictional students, in memory, login demo / demo-warden")
    args = ap.parse_args(argv)
    if args.demo:
        from .demo import fill
        svc = Service(Store())
        svc.s.set_password("demo", "demo-warden")
        print("Creating 1,000 fictional students (about half a minute)...", flush=True)
        links = fill(svc)
        base = f"http://{args.host}:{args.port}"
        print(f"\n  Warden console   {base}/staff     (demo / demo-warden)\n  Take the survey  {base}/s/{links['survey']}\n"
              f"  A student's room {base}/s/{links['room']}\n", flush=True)
    else:
        svc = Service(Store(args.db))
        if args.set_password:
            pw = os.environ.get("TRACH_PASSWORD") or secrets.token_urlsafe(12)
            if len(pw) < 10:
                sys.exit("TRACH_PASSWORD needs at least 10 characters")
            svc.s.set_password(args.set_password, pw)
            print(f"Password set for {args.set_password}" + ("" if os.environ.get("TRACH_PASSWORD") else f": {pw}"))
            return 0
        if not svc.s.one("SELECT 1 FROM staff"):
            sys.exit("No staff login yet. Run: python -m trach.product --db " + args.db + " --set-password warden")
    secure = args.base_url.startswith("https://")
    if args.host not in ("127.0.0.1", "localhost") and not secure:
        print("Warning: serving beyond this machine without an https:// --base-url. Survey answers would travel "
              "unencrypted.", file=sys.stderr)
    srv = serve(svc, args.host, args.port, args.base_url, secure)
    print(f"Trach is running on http://{args.host}:{srv.server_address[1]}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
