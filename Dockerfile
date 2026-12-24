# One college, one process, one SQLite file. See docs/DEPLOY.md.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app

COPY requirements.txt .
RUN grep -v '^pytest' requirements.txt > run.txt && pip install --no-cache-dir -r run.txt && rm run.txt

COPY trach ./trach
COPY web/app ./web/app
COPY web/roomverse/js/game.js ./web/roomverse/js/game.js

RUN useradd --system --uid 10001 --no-create-home trach && mkdir /data && chown trach:trach /data && chmod 700 /data
USER trach
VOLUME /data

EXPOSE 8000
STOPSIGNAL SIGINT
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/healthz', timeout=4)"]
ENTRYPOINT ["python", "-m", "trach.product", "--db", "/data/trach.db", "--host", "0.0.0.0", "--port", "8000"]
