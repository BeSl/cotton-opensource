param(
  # Never hardcode credentials. Provide them via parameters or the
  # COTTON_SERVER_HOST / COTTON_SERVER_PORT / COTTON_SERVER_USER /
  # COTTON_SERVER_PASSWORD environment variables (e.g. a local .env that is git-ignored).
  [string]$ServerHost = $env:COTTON_SERVER_HOST,
  [int]$ServerPort = $(if ($env:COTTON_SERVER_PORT) { [int]$env:COTTON_SERVER_PORT } else { 22 }),
  [string]$ServerUser = $(if ($env:COTTON_SERVER_USER) { $env:COTTON_SERVER_USER } else { "root" }),
  [string]$ServerPassword = $env:COTTON_SERVER_PASSWORD,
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
$frontendArchive = Join-Path $repoRoot "web-client-dist-upload.tar.gz"

Write-Host "==> Building frontend"
pnpm --dir (Join-Path $repoRoot "web-client") build

Write-Host "==> Creating deployment archive"
tar -czf $frontendArchive -C (Join-Path $repoRoot "web-client") dist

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
FRONTEND_ARCHIVE = r"$frontendArchive"
FRONTEND_PATH = r"$FrontendDeployPath"

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(HOST, port=PORT, username=USER, password=PASSWORD, timeout=20)

sftp = client.open_sftp()
sftp.put(FRONTEND_ARCHIVE, "/root/web-client-dist-upload.tar.gz")
sftp.close()

commands = [
    "set -e",
    f"mkdir -p {FRONTEND_PATH}",
    f"rm -rf {FRONTEND_PATH}/dist",
    f"cd {FRONTEND_PATH}",
    "tar -xzf /root/web-client-dist-upload.tar.gz",
    "systemctl restart cotton-web-client.service",
    "echo === Frontend ===",
    "curl -I http://127.0.0.1:4174/",
    "rm -f /root/web-client-dist-upload.tar.gz",
]

stdin, stdout, stderr = client.exec_command("bash -lc " + repr("; ".join(commands)), timeout=300)
print(stdout.read().decode("utf-8", errors="ignore"))
err = stderr.read().decode("utf-8", errors="ignore")
if err:
    print(err)
client.close()
"@

Write-Host "==> Uploading and deploying on server"
$pythonScript | python -

Write-Host "==> Cleaning local archive"
Remove-Item -LiteralPath $frontendArchive -ErrorAction SilentlyContinue

Write-Host "==> Deploy finished"