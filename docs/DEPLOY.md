# Running Trach for a college

One small server, one Python process, one SQLite file, one college. That's the whole system.
It needs no queue, cache or database server. Give each college its own copy.

- **Server:** 2 CPU cores, 4 GB of memory and 10 GB of disk is a sensible start (an estimate, not a
  measured minimum). Matching is the only heavy step. Try your own list size before intake.
- **You need:** a domain name such as `rooms.college.edu`, pointed at the server, and ports 80
  and 443 open. Port 8000 stays private.
- **Never run two copies on the same file.** Drafts are held in memory, so two processes would
  disagree. For the same reason, don't put it behind a load balancer.

## 1. Try it first

```bash
pip install -r requirements.txt
python -m trach.product --demo
```

This creates 1,000 fictional students in memory and prints the links to open. Nothing is saved.
The front page is at `/`. Its "try the survey" link (`/try`) opens a fictional student's survey here;
on a real installation it only leads back to the front page's own example.
The demo login is public knowledge, so never put the demo on the internet.

## 2. Install

### With Docker

```bash
docker build -t trach .
docker volume create trach-data
docker run --rm -v trach-data:/data trach --set-password warden     # prints a new password once
docker run -d --name trach --restart unless-stopped \
  -v trach-data:/data -p 127.0.0.1:8000:8000 \
  -e TRACH_BASE_URL=https://rooms.college.edu trach
```

`127.0.0.1:` in `-p` matters: without it, Docker opens port 8000 to everyone, without encryption.
The container runs as an ordinary user (id 10001) and keeps its data in the `/data` volume.

### Without Docker

```bash
sudo useradd --system --home /srv/trach --create-home trach
# put this repository in /opt/trach, owned by root
sudo python3 -m venv /opt/trach-env
sudo /opt/trach-env/bin/pip install -r /opt/trach/requirements.txt
sudo chmod 700 /srv/trach
cd /opt/trach && sudo -u trach /opt/trach-env/bin/python -m trach.product --db /srv/trach/trach.db --set-password warden
```

`/etc/systemd/system/trach.service`:

```ini
[Unit]
Description=Trach
After=network.target

[Service]
User=trach
WorkingDirectory=/opt/trach
Environment=TRACH_BASE_URL=https://rooms.college.edu
ExecStart=/opt/trach-env/bin/python -m trach.product --db /srv/trach/trach.db --port 8000
KillSignal=SIGINT
Restart=on-failure
UMask=0077
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/srv/trach

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now trach
```

### Options

| Option | Default | What it does |
|---|---|---|
| `--db FILE` | `trach.db` | The SQLite file. Created if missing |
| `--host` | `127.0.0.1` | Address to listen on. Keep the default unless you use a container |
| `--port` | `$PORT` or 8000 | Port to listen on |
| `--base-url` | `$TRACH_BASE_URL` | Public address. It goes into every survey link. When it starts with `https://`, sign-in cookies are sent over HTTPS only |
| `--set-password NAME` | | Creates or resets a staff login, then exits. Uses `$TRACH_PASSWORD` (10 characters or more), or prints a new password |
| `--demo` | | Fictional college, in memory |

The server won't start until there is at least one staff login.

## 3. HTTPS

Trach speaks plain HTTP and expects a proxy in front of it. [Caddy](https://caddyserver.com/docs/)
gets and renews the certificate by itself. `/etc/caddy/Caddyfile`:

```caddy
{
	# Drop callers who connect and then stall, so they can't use up Trach's 600 connections.
	servers {
		timeouts {
			read_header 5s
			read_body 10s
		}
	}
}

rooms.college.edu {
	encode gzip
	header Strict-Transport-Security "max-age=31536000"

	# Recommended: open the staff pages only from the campus network. Use your own range.
	@outside {
		path /staff /staff/* /api/staff/*
		not remote_ip 203.0.113.0/24
	}
	respond @outside "Open this from the campus network." 403

	reverse_proxy 127.0.0.1:8000
}
```

Three things to know, whichever proxy you use:

- **Don't log addresses under `/s/` or `/api/s/`.** They contain students' private links. Caddy
  keeps no access log unless you add one. In nginx, set `access_log off;` for this site.
- **Keep `--base-url` set.** Without it, links are built from whatever address the browser asked for.
- **The proxy must pass on the caller's address** in `X-Forwarded-For`, so that wrong passwords are
  counted per person. Caddy does this by itself. In nginx, add
  `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. Eight tries from one address
  close a login to that address for 15 minutes. Trach believes the header only when `--base-url`
  starts with `https://` and the proxy is on the same machine or a private network.

## 4. Staff logins

Give each person their own login, so the activity log says who did what:

```bash
docker run --rm -v trach-data:/data trach --set-password asha
```

This works while the server is running. Resetting a password also signs that person out
everywhere. A sign-in lasts 12 hours. Every login can see every hostel; there are no smaller roles yet, and no
command to delete a login. When someone leaves, reset their password and don't pass it on.

## 5. An intake, start to finish

1. Sign in at `/staff`. Set the college name, the contact students should ask, the dates, and the
   food rule for rooms if you have one. Students see that rule before the survey and on their room
   page. The survey never asks what anyone eats.
   Students are told to ask your contact, not the survey, about anything private that affects
   where they can live: a health need, a disability, food, safety. Decide who answers those, and
   place those students by hand and lock their rooms.
2. Import students (a CSV with roll number, name and hostel) and add rooms.
3. Open the survey and answer it yourself once, from a test student. Remove that student afterwards.
4. Download the links and send each student **their own**, with your usual mail merge or message
   service. Trach doesn't send messages. Treat the file like a list of passwords: don't post it in
   a group, and delete it when the links are out.
5. Send reminders with the "still waiting" download, which leaves out students who are done.
6. For students under 18, get a parent or guardian's permission your usual way and record it.
   Their answers aren't used until you do.
7. Close the survey, match, look at the rooms that need attention, approve, publish.
8. Two weeks after move-in the check-in opens on the same link. Look at it every day that week. The console says
   what came up in a room, never who said it.

Wrong PINs are limited too: after five in a row the student waits 15 minutes, and longer each time
after that, up to a day.

A student who loses their link or forgets their PIN gets a new link. A half-done survey then
starts again. A finished one still counts for matching, but its report stays shut. That's on purpose: otherwise
staff could open a student's answers by making a new link.

## 6. Backups

Copy the database with SQLite's own backup, which is safe while the server runs. Copying the file
with `cp` is not. Save as `/opt/trach-tools/backup.py`:

```python
import os, sqlite3, sys
os.umask(0o077)                                     # only the owner may read the copy
src, dst = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True), sqlite3.connect(sys.argv[2])
with dst:
    src.backup(dst)
assert dst.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
```

```bash
sudo -u trach python3 /opt/trach-tools/backup.py /srv/trach/trach.db /srv/trach/backup-$(date +%F).db
# with Docker
docker exec -i trach python - /data/trach.db /data/backup-$(date +%F).db < /opt/trach-tools/backup.py
```

Run it daily during intake, and before every match, publish and upgrade. Move copies to another
machine, encrypted. Keep few of them, and write down where they are: section 7 depends on it.

**To restore:** stop Trach. Move `trach.db`, `trach.db-wal` and `trach.db-shm` (if they exist) out of the way
together. An old `-wal` file next to a restored database can damage it. Put the backup in place
as `trach.db`, owned by the `trach` user, and start again. Practise this once before intake.

## 7. End of the year

"Erase answers" in the staff console removes every student's survey answers, reports,
check-ins and help messages, and the private parts of room pages. The room list, names, roll
numbers, consent records and activity log stay. It can't be undone.

**It doesn't reach your backups or downloaded files.** Delete every backup made before the erase,
and any links file still around. Restoring an old backup brings the answers back.

To erase one student during the year, use "erase" on that student. Agree on the date for the full
erase before you collect the first answer, and tell students what it is.

## 8. What the privacy promise does and doesn't cover

No screen or download in the staff console shows a student's answers. But the answers sit in
the database file unencrypted, because the matcher has to read them. **Whoever can read the file,
or a backup, can read the answers.** The PIN doesn't change that. So:

- Give server access to as few people as possible, and to no one in the hostel office.
- Turn on disk encryption, and encrypt backups.
- Put the names of the people with access in writing.

## 9. Before going live

- [ ] **A lawyer has read the setup against the DPDP Act and the DPDP Rules, 2025:** the notice
      students see, guardian permission under 18, how long you keep answers, who is responsible for
      what between the college and the vendor. Ask about under-18s by name: the exemption for
      schools and colleges covers tracking for educational activities or children's safety, and
      roommate matching and the private report, with its career directions, may fit neither.
      Guardian permission is built in as a recorded step.
      Whether that record is enough proof is for the lawyer to say.
- [ ] The questions have been tried with real students (design doc §4.6 and §19.6).
- [ ] `https://rooms.college.edu/healthz` says `ok`, and `http://` sends you to `https://`.
- [ ] Port 8000 doesn't answer from another machine.
- [ ] Links in the downloaded file start with `https://` and your domain.
- [ ] The staff pages don't open from outside the campus network.
- [ ] Every member of staff has their own login. The demo isn't running.
- [ ] You've restored a backup on a spare machine and signed in to it.
- [ ] Someone has done the survey on a cheap Android phone on mobile data.
- [ ] You've run a practice match with as many made-up students as you expect.
- [ ] There's a named person for urgent help requests, evenings and weekends included. Trach
      shows them in the console; it doesn't call or message anyone.
- [ ] There's a plan for students who say no to the survey. They still get a room.
- [ ] `web/roomverse` isn't offered to colleges. Its style and names borrow from the
      Spider-Verse films, so it shouldn't be sold as it is. The product only uses its
      `game.js` survey logic.

## 10. Upgrades

Back up, stop, replace the code (or build a new image), start, then check `/healthz` and one room.
If the question or deck version changed, don't upgrade between opening a survey and publishing
its rooms: students part-way through start the questions again, and answers to the old questions
can't be matched with answers to the new ones. After rooms are out it is safe: every student keeps
the report they were given. To go back, restore both the old code and the backup.
