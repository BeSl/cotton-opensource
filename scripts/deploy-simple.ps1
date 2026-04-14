param(
  [string]$ServerHost = "45.131.214.96",
  [int]$ServerPort = 22,
  [string]$ServerUser = "root",
  [string]$ServerPassword = "mzN3QBj8jeB3",
  [string]$BackendDeployPath = "/opt/cotton-backend-simple",
  [string]$FrontendDeployPath = "/opt/cotton-frontend-simple"
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$backendArchive = Join-Path $repoRoot "backend-simple-upload.tar.gz"
$frontendArchive = Join-Path $repoRoot "frontend-simple-dist-upload.tar.gz"
$deployEnvFile = Join-Path $repoRoot ".env.deploy.local"

Write-Host "==> Building web-client"
pnpm --dir (Join-Path $repoRoot "web-client") build

Write-Host "==> Checking server"
cargo check --manifest-path (Join-Path $repoRoot "server\Cargo.toml")

Write-Host "==> Creating deployment archives"
tar -czf $backendArchive `
  -C $repoRoot `
  server/Cargo.toml `
  server/Cargo.lock `
  server/.env.example `
  server/src
tar -czf $frontendArchive -C (Join-Path $repoRoot "web-client") dist

Write-Host "==> Ensuring Paramiko is available"
python -c "import paramiko" 2>$null
if ($LASTEXITCODE -ne 0) {
  python -m pip install --user paramiko
}

$pythonScript = @"
import paramiko
from pathlib import PurePosixPath
from textwrap import dedent

HOST = r"$ServerHost"
PORT = int($ServerPort)
USER = r"$ServerUser"
PASSWORD = r"$ServerPassword"
BACKEND_ARCHIVE = r"$backendArchive"
FRONTEND_ARCHIVE = r"$frontendArchive"
LOCAL_DEPLOY_ENV = r"$deployEnvFile"
BACKEND_PATH = r"$BackendDeployPath"
FRONTEND_PATH = r"$FrontendDeployPath"
REMOTE_BACKEND_ARCHIVE = "/root/backend-simple-upload.tar.gz"
REMOTE_FRONTEND_ARCHIVE = "/root/frontend-simple-dist-upload.tar.gz"
REMOTE_ENV_PATH = f"{BACKEND_PATH}/.env.runtime"


def run(client, command, timeout=1800, check=True):
    stdin, stdout, stderr = client.exec_command(command, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="ignore")
    err = stderr.read().decode("utf-8", errors="ignore")
    status = stdout.channel.recv_exit_status()
    if out:
        print(out)
    if err:
        print(err)
    if check and status != 0:
        raise RuntimeError(f"remote command failed ({status}): {command}")
    return out, err, status


def parse_env(text):
    values = {}
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(HOST, port=PORT, username=USER, password=PASSWORD, timeout=20)

sftp = client.open_sftp()
sftp.put(BACKEND_ARCHIVE, REMOTE_BACKEND_ARCHIVE)
sftp.put(FRONTEND_ARCHIVE, REMOTE_FRONTEND_ARCHIVE)
try:
    with open(LOCAL_DEPLOY_ENV, "rb") as local_env_file:
        sftp.putfo(local_env_file, REMOTE_ENV_PATH)
except FileNotFoundError:
    pass
sftp.close()

dockerfile_contents = dedent('''
FROM rust:bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends \\
    pkg-config libssl-dev build-essential ca-certificates \\
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# Cache dependency compilation separately from source changes.
COPY source/server/Cargo.toml source/server/Cargo.lock ./
RUN mkdir -p src \\
    && printf 'pub fn placeholder() {}\\n' > src/lib.rs \\
    && printf 'fn main() {}\\n' > src/main.rs
RUN cargo build --release || true

# Rebuild only the final crate when actual source changes.
COPY source/server/src ./src
RUN cargo build --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \\
    ca-certificates libssl3 curl \\
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/target/release/cotton-backend /usr/local/bin/cotton-backend
EXPOSE 8008
CMD ["/usr/local/bin/cotton-backend"]
''').strip() + "\\n"

frontend_server_script = dedent('''
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse
import os

DIST_DIR = Path("/opt/cotton-frontend-simple/dist")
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
''').strip() + "\\n"

frontend_service_contents = dedent('''
[Unit]
Description=Cotton Simple Frontend Static Server
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/cotton-frontend-simple
ExecStart=/usr/bin/python3 /opt/cotton-frontend-simple/serve.py
Restart=always
RestartSec=3
User=root

[Install]
WantedBy=multi-user.target
''').strip() + "\\n"

compose_livekit_override = '''
services:
  backend:
    env_file:
      - .env.runtime
  livekit:
    image: livekit/livekit-server:latest
    container_name: cotton-simple-livekit
    restart: unless-stopped
    env_file:
      - .env.runtime
    command:
      - --config
      - /etc/livekit.yaml
    volumes:
      - ./livekit.generated.yaml:/etc/livekit.yaml:ro
    ports:
      - "7880:7880"
      - "7881:7881"
      - "50100-50200:50100-50200/udp"
'''.strip() + "\\n"

compose_storage_override = '''
services:
  redis:
    image: redis:7-alpine
    container_name: cotton-simple-redis
    restart: unless-stopped
  backend:
    environment:
      REDIS_URL: redis://redis:6379/
      UPLOAD_DIR: /data/uploads
      WS_ALLOWED_ORIGINS: "https://cotton.chat,https://app.cotton.chat,http://45.131.214.96,http://45.131.214.96:1420,http://45.131.214.96:4174,http://localhost:1420,tauri://localhost,http://tauri.localhost,https://tauri.localhost"
    volumes:
      - /opt/cotton-backend-simple/uploads:/data/uploads
'''.strip() + "\\n"

run(
    client,
    "bash -lc " + repr("; ".join([
        "set -e",
        f"mkdir -p {BACKEND_PATH}/source",
        f"mkdir -p {BACKEND_PATH}/uploads",
        f"mkdir -p {FRONTEND_PATH}",
        f"rm -rf {BACKEND_PATH}/source/server",
        f"rm -rf {FRONTEND_PATH}/dist",
        f"cd {BACKEND_PATH}/source",
        f"tar -xzf {REMOTE_BACKEND_ARCHIVE}",
        f"cd {FRONTEND_PATH}",
        f"tar -xzf {REMOTE_FRONTEND_ARCHIVE}",
    ])),
)

sftp = client.open_sftp()
with sftp.file(f"{BACKEND_PATH}/Dockerfile", "w") as remote_file:
    remote_file.write(dockerfile_contents)
with sftp.file(f"{BACKEND_PATH}/compose.livekit.generated.yml", "w") as remote_file:
    remote_file.write(compose_livekit_override)
with sftp.file(f"{BACKEND_PATH}/compose.storage.generated.yml", "w") as remote_file:
    remote_file.write(compose_storage_override)
with sftp.file(f"{FRONTEND_PATH}/serve.py", "w") as remote_file:
    remote_file.write(frontend_server_script)
with sftp.file("/etc/systemd/system/cotton-frontend-simple.service", "w") as remote_file:
    remote_file.write(frontend_service_contents)

env_exists = True
try:
    with sftp.file(REMOTE_ENV_PATH, "r") as remote_file:
        env_contents = remote_file.read().decode("utf-8", errors="ignore")
except IOError:
    env_exists = False
    env_contents = ""

if not env_exists:
    bootstrap_env = dedent(f'''
    # Fill this file once and keep it stable between deploys.
    LIVEKIT_URL=ws://{HOST}:7880
    LIVEKIT_HEALTH_URL=http://livekit:7880
    LIVEKIT_API_KEY=
    LIVEKIT_API_SECRET=
    ''').strip() + "\\n"
    with sftp.file(REMOTE_ENV_PATH, "w") as remote_file:
        remote_file.write(bootstrap_env)
    sftp.close()
    client.close()
    raise RuntimeError(
        f"missing {REMOTE_ENV_PATH}; created a template, fill LIVEKIT_API_KEY and LIVEKIT_API_SECRET on the server and rerun deploy"
    )

env_values = parse_env(env_contents)
required_keys = ["LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"]
missing = [key for key in required_keys if not env_values.get(key)]
if missing:
    sftp.close()
    client.close()
    raise RuntimeError(
        f"{REMOTE_ENV_PATH} is missing required values: {', '.join(missing)}"
    )

livekit_url = env_values.get("LIVEKIT_URL", f"ws://{HOST}:7880")
livekit_health_url = env_values.get("LIVEKIT_HEALTH_URL", "http://livekit:7880")
livekit_config = dedent(f'''
port: 7880
log_level: info
rtc:
  tcp_port: 7881
  port_range_start: 50100
  port_range_end: 50200
  use_external_ip: true
keys:
  {env_values["LIVEKIT_API_KEY"]}: {env_values["LIVEKIT_API_SECRET"]}
webhook:
  api_key: "{env_values["LIVEKIT_API_KEY"]}"
  urls:
    - "http://backend:8008/api/v1/livekit/webhook"
''').strip() + "\\n"

with sftp.file(f"{BACKEND_PATH}/livekit.generated.yaml", "w") as remote_file:
    remote_file.write(livekit_config)
sftp.close()

deploy_script = dedent(f'''
set -e
cd {BACKEND_PATH}
systemctl daemon-reload
systemctl restart cotton-frontend-simple.service

export LIVEKIT_URL="{livekit_url}"
export LIVEKIT_HEALTH_URL="{livekit_health_url}"

docker compose -f compose.yml -f compose.storage.generated.yml -f compose.livekit.generated.yml up -d --build

attempt=0
until curl -fsS http://127.0.0.1:8008/health >/tmp/cotton-health.json 2>/tmp/cotton-health.err; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then
    echo "Backend health check failed after $attempt attempts"
    echo "=== docker compose ps ==="
    docker compose -f compose.yml -f compose.storage.generated.yml -f compose.livekit.generated.yml ps || true
    echo "=== backend logs ==="
    docker compose -f compose.yml -f compose.storage.generated.yml -f compose.livekit.generated.yml logs --tail=200 backend || true
    echo "=== health stderr ==="
    cat /tmp/cotton-health.err || true
    exit 1
  fi
  sleep 2
done

echo "=== Services ==="
docker ps -a --format 'table {{{{.Names}}}}\\t{{{{.Image}}}}\\t{{{{.Status}}}}\\t{{{{.Ports}}}}' | grep cotton || true
echo
echo "=== Health ==="
cat /tmp/cotton-health.json
echo
echo "=== Upload Dir ==="
ls -la {BACKEND_PATH}/uploads || true
echo
echo "=== LiveKit ==="
docker ps --filter name=cotton-simple-livekit --format 'table {{{{.Names}}}}\\t{{{{.Status}}}}\\t{{{{.Ports}}}}' || true
echo
curl -I http://127.0.0.1:7880/ || true
echo
echo "=== Frontend ==="
curl -I http://127.0.0.1:4174/ || true
rm -f {REMOTE_BACKEND_ARCHIVE} {REMOTE_FRONTEND_ARCHIVE} /tmp/cotton-health.json /tmp/cotton-health.err
''').strip()

run(client, "bash -lc " + repr(deploy_script), timeout=1800)
client.close()
"@

Write-Host "==> Uploading and deploying on server"
$pythonScript | python -

Write-Host "==> Cleaning local archives"
Remove-Item -LiteralPath $backendArchive -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $frontendArchive -ErrorAction SilentlyContinue

Write-Host "==> Deploy finished"
