$ServerHost = "45.131.214.96"
$ServerUser = "root"
$ServerPassword = "mzN3QBj8jeB3"

$pythonScript = @'
import paramiko

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect("45.131.214.96", port=22, username="root", password="mzN3QBj8jeB3", timeout=20)

commands = [
    "echo === Docker containers ===",
    "docker ps -a | grep livekit || echo No LiveKit container found",
    "echo",
    "echo === LiveKit health ===",
    "curl -I http://127.0.0.1:7880/ || echo LiveKit not responding",
    "echo",
    "echo === Backend ready check ===",
    "curl http://127.0.0.1:8008/ready || echo Backend ready check failed",
    "echo",
    "echo === Docker compose files ===",
    "ls -la /opt/cotton-server/*.yml",
]

stdin, stdout, stderr = client.exec_command("bash -lc " + repr("; ".join(commands)), timeout=30)
print(stdout.read().decode("utf-8", errors="ignore"))
err = stderr.read().decode("utf-8", errors="ignore")
if err:
    print("STDERR:", err)
client.close()
'@

python -c $pythonScript
