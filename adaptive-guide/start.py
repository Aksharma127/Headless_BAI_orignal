"""Start BAI in its own environment with one local port."""
import json
from ipaddress import IPv4Address, IPv4Network
import os
from pathlib import Path
import subprocess
import sys
import threading
import time
from urllib.request import urlopen
import webbrowser

ROOT = Path(__file__).resolve().parent
PORT = int(os.environ.get("BAI_PORT", 8010))
HOST = IPv4Address(os.environ.get("BAI_HOST", "127.0.0.1"))
if not any(HOST in IPv4Network(cidr) for cidr in ("127.0.0.0/8", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")):
    raise SystemExit("Choose localhost or one private network address for BAI_HOST.")
URL = f"http://{HOST}:{PORT}/"
PYTHON = ROOT / (".venv/Scripts/python.exe" if os.name == "nt" else ".venv/bin/python")


def ready():
    try:
        with urlopen(URL + "health", timeout=0.5) as response:
            return json.load(response).get("learning") == "opt_in"
    except (OSError, ValueError, AttributeError):
        return False


def open_preview():
    for _ in range(75):
        if ready():
            webbrowser.open(URL)
            return
        time.sleep(0.2)


def start():
    os.chdir(ROOT)
    if ready():
        print("BAI is already running at", URL)
        if "--no-browser" not in sys.argv:
            webbrowser.open(URL)
        return
    if sys.version_info < (3, 11):
        raise SystemExit("BAI needs Python 3.11 or newer.")
    if not PYTHON.exists():
        print("Creating a local Python environment...", flush=True)
        subprocess.check_call([sys.executable, "-m", "venv", ".venv"])
    if subprocess.call([PYTHON, "-c", "import fastapi, pydantic, uvicorn"], stderr=subprocess.DEVNULL):
        subprocess.check_call([PYTHON, "-m", "pip", "install", "-r", "requirements.txt"])
    if "--no-browser" not in sys.argv:
        threading.Thread(target=open_preview, daemon=True).start()
    print("Open", URL, "and press Ctrl+C here to stop the server.", flush=True)
    try:
        return subprocess.call([PYTHON, "-B", "-m", "uvicorn", "backend.main:app",
                                "--host", str(HOST), "--port", str(PORT), "--no-access-log"])
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    sys.exit(start())
