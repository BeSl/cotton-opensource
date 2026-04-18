param(
  [string]$ServerHost = "45.131.214.96",
  [int]$ServerPort = 22,
  [string]$ServerUser = "root",
  [string]$ServerPassword = "mzN3QBj8jeB3",
  [string]$FrontendDeployPath = "/opt/cotton-web-client"
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$frontendArchive = Join-Path $repoRoot "web-client-dist-upload.tar.gz"

Write-Host "==> Building frontend-simple"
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
    "systemctl restart cotton-frontend-simple.service",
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