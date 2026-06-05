param(
  # Never hardcode credentials. Provide them via parameters or the
  # COTTON_SERVER_HOST / COTTON_SERVER_PORT / COTTON_SERVER_USER /
  # COTTON_SERVER_PASSWORD environment variables (e.g. a local .env that is git-ignored).
  [string]$ServerHost = $env:COTTON_SERVER_HOST,
  [int]$ServerPort = $(if ($env:COTTON_SERVER_PORT) { [int]$env:COTTON_SERVER_PORT } else { 22 }),
  [string]$ServerUser = $(if ($env:COTTON_SERVER_USER) { $env:COTTON_SERVER_USER } else { "root" }),
  [string]$ServerPassword = $env:COTTON_SERVER_PASSWORD,
  [string]$BackendDeployPath = "/opt/cotton-server",
  [string]$FrontendDeployPath = "/opt/cotton-web-client"
)

$ErrorActionPreference = "Stop"

if (-not $ServerHost) {
  throw "Server host is required. Pass -ServerHost or set the COTTON_SERVER_HOST environment variable."
}
if (-not $ServerPassword) {
  throw "Server password is required. Pass -ServerPassword or set the COTTON_SERVER_PASSWORD environment variable."
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$backendArchive = Join-Path $repoRoot "server-upload.tar.gz"
$frontendArchive = Join-Path $repoRoot "web-client-dist-upload.tar.gz"

Write-Host "==> Building frontend"
pnpm --dir (Join-Path $repoRoot "web-client") build

Write-Host "==> Checking backend"
cargo check --manifest-path (Join-Path $repoRoot "server\Cargo.toml")

Write-Host "==> Creating deployment archives"
tar -czf $backendArchive --exclude=server/target --exclude=server/.git --exclude=server/.idea -C $repoRoot server
tar -czf $frontendArchive -C (Join-Path $repoRoot "web-client") dist

Write-Host "==> Ensuring Paramiko is available"
python -c "import paramiko" 2>$null
if ($LASTEXITCODE -ne 0) {
  python -m pip install --user paramiko
}

$pythonScript = @"
import paramiko
import secrets
from textwrap import dedent

HOST = r"$ServerHost"
PORT = int($ServerPort)
USER = r"$ServerUser"
PASSWORD = r"$ServerPassword"
BACKEND_ARCHIVE = r"$backendArchive"
FRONTEND_ARCHIVE = r"$frontendArchive"
BACKEND_PATH = r"$BackendDeployPath"
FRONTEND_PATH = r"$FrontendDeployPath"

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(HOST, port=PORT, username=USER, password=PASSWORD, timeout=20)

sftp = client.open_sftp()
sftp.put(BACKEND_ARCHIVE, "/root/server-upload.tar.gz")
sftp.put(FRONTEND_ARCHIVE, "/root/web-client-dist-upload.tar.gz")
sftp.close()

livekit_api_key = "cotton_" + secrets.token_hex(12)
livekit_api_secret = secrets.token_urlsafe(36)
livekit_url = f"ws://{HOST}:7880"
dockerfile_contents = dedent('''
FROM rust:bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config libssl-dev build-essential ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY source/server/ /app/
RUN cargo build --release -p cotton

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libssl3 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/target/release/cotton-backend /usr/local/bin/cotton-backend
EXPOSE 8008
CMD ["/usr/local/bin/cotton-backend"]
''').strip() + "\n"
frontend_server_script = dedent('''
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse
import os

DIST_DIR = Path("/opt/cotton-web-client/dist")
PORT = 4174

class SpaHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        parsed = urlparse(path)
        clean = unquote(parsed.path.lstrip("/"))
        return str(DIST_DIR / clean)

    def do_GET(self):
        parsed = urlparse(self.path)
        target = DIST_DIR / parsed.path.lstrip("/")
        if parsed.path in ("/", ""):
            self.path = "/index.html"
            return super().do_GET()
        if target.exists() and target.is_file():
            return super().do_GET()
        if "." not in Path(parsed.path).name:
            self.path = "/index.html"
            return super().do_GET()
        return super().do_GET()

    def do_HEAD(self):
        parsed = urlparse(self.path)
        target = DIST_DIR / parsed.path.lstrip("/")
        if parsed.path in ("/", ""):
            self.path = "/index.html"
            return super().do_HEAD()
        if target.exists() and target.is_file():
            return super().do_HEAD()
        if "." not in Path(parsed.path).name:
            self.path = "/index.html"
            return super().do_HEAD()
        return super().do_HEAD()

if __name__ == "__main__":
    os.chdir(DIST_DIR)
    httpd = ThreadingHTTPServer(("0.0.0.0", PORT), SpaHandler)
    httpd.serve_forever()
''').strip() + "\n"
frontend_service_contents = dedent('''
[Unit]
Description=Cotton Web Client Static Server
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/cotton-web-client
ExecStart=/usr/bin/python3 /opt/cotton-web-client/serve.py
Restart=always
RestartSec=3
User=root

[Install]
WantedBy=multi-user.target
''').strip() + "\n"
livekit_config = f'''
port: 7880
log_level: info
rtc:
  tcp_port: 7881
  port_range_start: 50100
  port_range_end: 50200
  use_external_ip: true
keys:
  {livekit_api_key}: {livekit_api_secret}
webhook:
  api_key: "{livekit_api_key}"
  urls:
    - "http://backend:8008/api/v1/livekit/webhook"
'''.strip()
compose_override = f'''
services:
  backend:
    environment:
      LIVEKIT_URL: "{livekit_url}"
      LIVEKIT_HEALTH_URL: "http://livekit:7880"
      LIVEKIT_API_KEY: "{livekit_api_key}"
      LIVEKIT_API_SECRET: "{livekit_api_secret}"
  livekit:
    image: livekit/livekit-server:latest
    container_name: cotton-simple-livekit
    restart: unless-stopped
    environment:
      LIVEKIT_CONFIG: |
{chr(10).join("        " + line for line in livekit_config.splitlines())}
    ports:
      - "7880:7880"
      - "7881:7881"
      - "50100-50200:50100-50200/udp"
''' 

compose_storage_override = '''
services:
  db:
    image: postgres:16-alpine
    container_name: cotton-simple-db
    restart: unless-stopped
    environment:
      POSTGRES_DB: cotton
      POSTGRES_USER: cotton
      POSTGRES_PASSWORD: cotton_secure_password
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U cotton"]
      interval: 10s
      timeout: 5s
      retries: 3
  redis:
    image: redis:7-alpine
    container_name: cotton-simple-redis
    restart: unless-stopped
  backend:
    depends_on:
      - db
      - redis
    environment:
      DATABASE_URL: postgresql://cotton:cotton_secure_password@db:5432/cotton
      REDIS_URL: redis://redis:6379/
      UPLOAD_DIR: /data/uploads
      WS_ALLOWED_ORIGINS: "http://$ServerHost,http://${ServerHost}:1420,http://localhost:1420,tauri://localhost,https://tauri.localhost"
    volumes:
      - /opt/cotton-server/uploads:/data/uploads
volumes:
  postgres-data:
'''.strip()

commands = [
    "set -e",
    f"mkdir -p {BACKEND_PATH}/source",
    f"mkdir -p {BACKEND_PATH}/uploads",
f"rm -rf {BACKEND_PATH}/source/server",
f"cd {BACKEND_PATH}/source",
"tar -xzf /root/server-upload.tar.gz",
f"mkdir -p {FRONTEND_PATH}",
f"rm -rf {FRONTEND_PATH}/dist",
f"cd {FRONTEND_PATH}",
"tar -xzf /root/web-client-dist-upload.tar.gz",
"systemctl restart cotton-web-client.service",
]

stdin, stdout, stderr = client.exec_command("bash -lc " + repr("; ".join(commands)), timeout=1800)
print(stdout.read().decode("utf-8", errors="ignore"))
err = stderr.read().decode("utf-8", errors="ignore")
if err:
    print(err)

sftp = client.open_sftp()
with sftp.file(f"{BACKEND_PATH}/Dockerfile", "w") as remote_file:
    remote_file.write(dockerfile_contents)
with sftp.file(f"{BACKEND_PATH}/compose.livekit.generated.yml", "w") as remote_file:
    remote_file.write(compose_override)
with sftp.file(f"{BACKEND_PATH}/compose.storage.generated.yml", "w") as remote_file:
    remote_file.write(compose_storage_override)
with sftp.file(f"{FRONTEND_PATH}/serve.py", "w") as remote_file:
    remote_file.write(frontend_server_script)
with sftp.file("/etc/systemd/system/cotton-web-client.service", "w") as remote_file:
    remote_file.write(frontend_service_contents)
sftp.close()

deploy_commands = [
    "set -e",
    f"cp -r {BACKEND_PATH}/source/server/* {BACKEND_PATH}/",
    f"rm -rf {BACKEND_PATH}/source",
    f"cd {BACKEND_PATH}",
    "systemctl daemon-reload",
    "systemctl restart cotton-web-client.service",
    "docker compose -f compose.yml -f compose.storage.generated.yml -f compose.livekit.generated.yml up -d --build",
    "echo === Services ===",
    "docker ps -a --format 'table {{.Names}}\\t{{.Image}}\\t{{.Status}}\\t{{.Ports}}' | grep cotton || true",
    "echo",
    "echo === Health ===",
    "curl -sS http://127.0.0.1:8008/health",
    "echo",
    "echo === Upload Dir ===",
    f"ls -la {BACKEND_PATH}/uploads || true",
    "echo",
    "echo === LiveKit ===",
    "docker ps --filter name=cotton-simple-livekit --format 'table {{.Names}}\\t{{.Status}}\\t{{.Ports}}' || true",
    "echo",
    "curl -I http://127.0.0.1:7880/ || true",
    "echo",
    "echo === Frontend ===",
    "curl -I http://127.0.0.1:3000/ || true",
    "rm -f /root/server-upload.tar.gz /root/web-client-dist-upload.tar.gz",
]

stdin, stdout, stderr = client.exec_command("bash -lc " + repr("; ".join(deploy_commands)), timeout=1800)
print(stdout.read().decode("utf-8", errors="ignore"))
err = stderr.read().decode("utf-8", errors="ignore")
if err:
    print(err)
client.close()
"@

Write-Host "==> Uploading and deploying on server"
$pythonScript | python -

Write-Host "==> Cleaning local archives"
Remove-Item -LiteralPath $backendArchive -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $frontendArchive -ErrorAction SilentlyContinue

Write-Host "==> Deploy finished"
