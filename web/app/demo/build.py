"""Assemble the browser-only demo into a folder that any static host can serve.

    python web/app/demo/build.py <folder>

The student app and the staff console are the product's own files, copied byte for byte. Only the
pages change: paths become relative, and the one script that talks to the server (``student/api.js``,
``staff/api.js``) is swapped for its stand-in in this folder. Pages list their own files, so a script
added to the product is in the next build without touching this one. Existing files in <folder> that
the build doesn't write are left alone and reported.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

DEMO = Path(__file__).resolve().parent
APP = DEMO.parent
ROOTS = {"/static/app/": (APP, ""), "/static/engine/": (APP.parent / "roomverse" / "js", "engine/")}

ENGINE = ["/static/app/demo/persona-data.js", "/static/app/demo/persona.js", "/static/app/demo/demo.js"]
SWAP = {        # page -> (template, the server script, what stands in for it, the recorded data it reads)
    "index.html": (APP / "home.html", None, [], None),
    "student.html": (APP / "student.html", "/static/app/student/api.js", [*ENGINE, "/static/app/demo/student-api.js"], "friends.json"),
    "staff.html": (APP / "staff.html", "/static/app/staff/api.js",
                   ["/static/app/shared/survey-data.js", "/static/engine/game.js", *ENGINE, "/static/app/demo/staff-api.js"], "college.json"),
}
# The front page's own addresses, and what they are when there is no server.
LINKS = {'href="/try"': 'href="student.html"', 'href="/staff"': 'href="staff.html"',
         "<!-- demo: a finished room -->": '<a class="quiet" href="student.html#room">See a finished room</a>',
         "<title>": '<meta name="robots" content="noindex">\n<meta name="claude:search" content="A clickable demo of a hostel roommate '
                    "matching product in bold matchbox label style. Take a first-year's survey, open the private report, see the matched "
                    'room, and run a hostel office with 1,000 fictional students.">\n<title>'}
REF = re.compile(r'(?<=["\'])(/static/(?:app|engine)/[^"\'?#]+)')
FORBIDDEN = re.compile(r"""["'(]/(?:(?:static|api|s)/|staff|try)""")


def page(name: str) -> tuple[str, set[str]]:
    """(html with relative paths, the /static/ files it needs)."""
    template, server, stand_in, _ = SWAP[name]
    html = template.read_text(encoding="utf-8")
    if server:
        tag = f'<script src="{server}"></script>\n'
        if html.count(tag) != 1:
            raise SystemExit(f"{template.name} should load {server} exactly once, on a line of its own")
        extra = [s for s in stand_in if f'src="{s}"' not in html]
        html = html.replace(tag, "".join(f'<script src="{s}"></script>\n' for s in extra))
        css = '<link rel="stylesheet" href="/static/app/demo/demo.css">\n'
        html = html.replace("</head>", css + "</head>")
    if name == "index.html":
        for old, new in LINKS.items():
            if old not in html:
                raise SystemExit(f"{template.name} no longer has {old}")
            html = html.replace(old, new)
    refs = set(REF.findall(html))
    for ref in refs:
        html = html.replace(ref, target(ref)[1])
    if (bad := FORBIDDEN.search(html)):
        raise SystemExit(f"{name} still points at the server near: {html[bad.start():bad.start() + 60]!r}")
    return html, refs


def target(ref: str) -> tuple[Path, str]:
    """/static/... -> (source file, path in the build)."""
    for prefix, (root, folder) in ROOTS.items():
        if ref.startswith(prefix):
            return root / ref[len(prefix):], folder + ref[len(prefix):]
    raise SystemExit(f"Don't know where {ref} lives")


def build(out: Path) -> dict[str, int]:
    files: dict[str, bytes] = {f"shared/fonts/{f.name}": f.read_bytes() for f in (APP / "shared" / "fonts").glob("*-OFL.txt")}
    for name, (_, _, _, data) in SWAP.items():
        html, refs = page(name)
        files[name] = html.encode()
        if data:
            files[data] = (DEMO / data).read_bytes()
        for ref in refs:
            src, dst = target(ref)
            files[dst] = src.read_bytes()
            if src.suffix == ".css":
                for u in re.findall(r"url\(([^)]+)\)", src.read_text(encoding="utf-8")):
                    u = u.strip("\"'")
                    if not u.startswith("data:"):
                        files[str(Path(dst).parent / u)] = (src.parent / u).read_bytes()
    for dst, body in files.items():
        path = out / dst
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body)
    stale = sorted(str(p.relative_to(out)) for p in out.rglob("*") if p.is_file() and str(p.relative_to(out)) not in files)
    if stale:
        print("Not part of this build, left alone: " + ", ".join(stale))
    return {k: len(v) for k, v in sorted(files.items())}


def main(argv: list[str]) -> int:
    if len(argv) != 1:
        raise SystemExit(__doc__)
    sizes = build(Path(argv[0]))
    for k, n in sizes.items():
        print(f"{n:>8}  {k}")
    print(f"{sum(sizes.values()) // 1024} KB in {len(sizes)} files. Open index.html.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
