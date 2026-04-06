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

Write-Host "==> Building frontend-simple"
pnpm --dir (Join-Path $repoRoot "frontend-simple") build

Write-Host "==> Checking backend-simple"
cargo check --manifest-path (Join-Path $repoRoot "backend-simple\Cargo.toml")

Write-Host "==> Creating deployment archives"
tar -czf $backendArchive --exclude=backend-simple/target --exclude=backend-simple/.git --exclude=backend-simple/.idea -C $repoRoot backend-simple
tar -czf $frontendArchive -C (Join-Path $repoRoot "frontend-simple") dist

Write-Host "==> Ensuring Paramiko is available"
python -c "import paramiko" 2>$null
if ($LASTEXITCODE -ne 0) {
  python -m pip install --user paramiko
}

$pythonScript = @"
import paramiko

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
sftp.put(BACKEND_ARCHIVE, "/root/backend-simple-upload.tar.gz")
sftp.put(FRONTEND_ARCHIVE, "/root/frontend-simple-dist-upload.tar.gz")
sftp.close()

commands = [
    "set -e",
    f"mkdir -p {BACKEND_PATH}/source",
    f"rm -rf {BACKEND_PATH}/source/backend-simple",
    f"cd {BACKEND_PATH}/source",
    "tar -xzf /root/backend-simple-upload.tar.gz",
    f"cd {BACKEND_PATH}",
    "docker compose -f compose.yml up -d --build",
    f"mkdir -p {FRONTEND_PATH}",
    f"rm -rf {FRONTEND_PATH}/dist",
    f"cd {FRONTEND_PATH}",
    "tar -xzf /root/frontend-simple-dist-upload.tar.gz",
    "systemctl restart cotton-frontend-simple.service",
    "rm -f /root/backend-simple-upload.tar.gz /root/frontend-simple-dist-upload.tar.gz",
    "echo === Services ===",
    "docker ps -a --format 'table {{.Names}}\\t{{.Image}}\\t{{.Status}}\\t{{.Ports}}' | grep cotton || true",
    "echo",
    "echo === Health ===",
    "curl -sS http://127.0.0.1:8008/health",
    "echo",
    "echo === Frontend ===",
    "curl -I http://127.0.0.1:4174/ || true",
]

stdin, stdout, stderr = client.exec_command("bash -lc " + repr("; ".join(commands)), timeout=1800)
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
