@echo off & chcp 65001 >nul & title JEEBLI - Unified Single-Window Runner & cd /d "%~dp0" & (if exist "%~dp0backend\.venv\Scripts\python.exe" ("%~dp0backend\.venv\Scripts\python.exe" -x -u "%~f0" %*) else (python -x -u "%~f0" %*)) & goto :eof
import argparse
import os
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

ROOT = Path(os.getcwd()).resolve()
BACKEND_DIR = ROOT / "backend"
ADMIN_WEB_DIR = ROOT / "admin-web"
VENV_PYTHON = BACKEND_DIR / ".venv" / "Scripts" / "python.exe"
PYTHON_EXE = str(VENV_PYTHON if VENV_PYTHON.is_file() else Path(sys.executable))


def is_port_open(host: str, port: int, timeout: float = 0.3) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def stream_output(name: str, pipe) -> None:
    try:
        for line in iter(pipe.readline, ""):
            if not line:
                break
            sys.stdout.write(f"[{name}] {line}")
            sys.stdout.flush()
    finally:
        try:
            pipe.close()
        except Exception:
            pass


def run_step(label: str, cmd: list[str], cwd: Path) -> int:
    print(f"[RUNNER] {label}...")
    proc = subprocess.run(cmd, cwd=str(cwd))
    return proc.returncode


def main() -> int:
    parser = argparse.ArgumentParser(description="JEEBLI Single-Window System Runner")
    parser.add_argument("--check", action="store_true", help="Verify runtime & exit without starting servers")
    parser.add_argument("--seed", action="store_true", help="Run seed_dev_data before starting")
    parser.add_argument("--port", default="8000", help="Django HTTP port (default 8000)")
    args = parser.parse_args()

    print("=" * 64)
    print("  JEEBLI | جيبلي — Unified Single-Window System Runner")
    print("=" * 64)

    manage_py = BACKEND_DIR / "manage.py"
    if not manage_py.is_file():
        print("[ERROR] backend/manage.py not found.")
        return 1

    redis_up = is_port_open("127.0.0.1", 6379)
    admin_ready = (ADMIN_WEB_DIR / "package.json").is_file()
    celery_app_ready = (BACKEND_DIR / "config" / "celery.py").is_file()

    print(f"[RUNNER] Python: {PYTHON_EXE}")
    print(f"[RUNNER] Backend API: Ready (port {args.port})")
    print(f"[RUNNER] Admin Web: {'Ready (Vite)' if admin_ready else 'Pending later phase (skipped)'}")
    print(f"[RUNNER] Redis/Celery: {'Ready' if (redis_up and celery_app_ready) else 'Not active in this phase/host (skipped)'}")

    if args.check:
        rc = run_step("Running Django system check", [PYTHON_EXE, "manage.py", "check"], BACKEND_DIR)
        if rc != 0:
            return rc
        print("[RUNNER] --check completed successfully inside single window.")
        return 0

    rc = run_step("Applying database migrations", [PYTHON_EXE, "manage.py", "migrate", "--noinput"], BACKEND_DIR)
    if rc != 0:
        return rc

    if args.seed:
        rc = run_step("Seeding development data", [PYTHON_EXE, "manage.py", "seed_dev_data"], BACKEND_DIR)
        if rc != 0:
            return rc

    processes: list[tuple[str, subprocess.Popen]] = []
    threads: list[threading.Thread] = []

    env = os.environ.copy()
    env["PYTHONUNBUFFERED"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"

    def spawn(tag: str, cmd: list[str], cwd: Path) -> None:
        proc = subprocess.Popen(
            cmd,
            cwd=str(cwd),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            env=env,
        )
        processes.append((tag, proc))
        t = threading.Thread(target=stream_output, args=(tag, proc.stdout), daemon=True)
        t.start()
        threads.append(t)

    # All services run inside THIS SINGLE console window (no extra cmd windows).
    spawn(
        "BACKEND",
        [PYTHON_EXE, "manage.py", "runserver", f"0.0.0.0:{args.port}", "--noreload"],
        BACKEND_DIR,
    )

    if admin_ready:
        npm_exe = shutil.which("npm.cmd") or shutil.which("npm")
        if npm_exe:
            spawn("ADMIN-WEB", [npm_exe, "run", "dev"], ADMIN_WEB_DIR)

    if redis_up and celery_app_ready:
        spawn("CELERY", [PYTHON_EXE, "-m", "celery", "-A", "config", "worker", "-l", "info"], BACKEND_DIR)

    print(f"[RUNNER] All active services running in this single window:")
    if admin_ready:
        print(f"[RUNNER]   Admin Dashboard (React): http://127.0.0.1:5173/")
    print(f"[RUNNER]   Backend Portal         : http://127.0.0.1:{args.port}/")
    print(f"[RUNNER]   Django Technical Admin : http://127.0.0.1:{args.port}/admin/")
    print(f"[RUNNER]   Swagger API Docs       : http://127.0.0.1:{args.port}/api/docs/")
    print("[RUNNER] Press Ctrl+C to stop all services cleanly.")

    def shutdown(*_unused) -> None:
        print("\n[RUNNER] Stopping all services...")
        for tag, proc in processes:
            if proc.poll() is None:
                try:
                    proc.terminate()
                except Exception:
                    pass
        deadline = time.time() + 5.0
        for tag, proc in processes:
            while proc.poll() is None and time.time() < deadline:
                time.sleep(0.1)
            if proc.poll() is None:
                try:
                    proc.kill()
                except Exception:
                    pass

    signal.signal(signal.SIGINT, lambda s, f: shutdown())
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, lambda s, f: shutdown())

    try:
        while True:
            for tag, proc in processes:
                code = proc.poll()
                if code is not None:
                    print(f"[RUNNER] Process {tag} exited with code {code}.")
                    shutdown()
                    return code
            time.sleep(0.5)
    except KeyboardInterrupt:
        shutdown()
        return 0


if __name__ == "__main__":
    sys.exit(main())
