@echo off & chcp 65001 >nul & title JEEBLI - Mobile App Runner & cd /d "%~dp0" & (if exist "%~dp0backend\.venv\Scripts\python.exe" ("%~dp0backend\.venv\Scripts\python.exe" -x -u "%~f0" %*) else (python -x -u "%~f0" %*)) & goto :eof
import argparse
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(os.getcwd()).resolve()
APP_DIR = ROOT / "apps" / "customer_app"
ANDROID_DIR = APP_DIR / "android"
APK_PATH = APP_DIR / "build" / "app" / "outputs" / "flutter-apk" / "app-debug.apk"

FLUTTER_BAT = Path(r"D:\flutter\bin\flutter.bat")
JAVA_HOME_DIR = Path(r"D:\android-studio\jbr")
ADB_EXE = Path(r"C:\Users\mega\AppData\Local\Android\Sdk\platform-tools\adb.exe")
APP_ID = "com.jeebli.customer_app"
MAIN_ACTIVITY = f"{APP_ID}/.MainActivity"


def build_env() -> dict[str, str]:
    env = os.environ.copy()
    env["PYTHONUTF8"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"
    if JAVA_HOME_DIR.is_dir():
        env["JAVA_HOME"] = str(JAVA_HOME_DIR)
        env["PATH"] = f"{JAVA_HOME_DIR / 'bin'};{FLUTTER_BAT.parent};{env.get('PATH', '')}"
    return env


def get_connected_devices(env: dict[str, str]) -> tuple[list[tuple[str, str]], list[str]]:
    if not ADB_EXE.is_file():
        return [], []
    proc = subprocess.run(
        [str(ADB_EXE), "devices", "-l"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
    )
    ready: list[tuple[str, str]] = []
    other: list[str] = []
    for line in proc.stdout.splitlines()[1:]:
        line = line.strip()
        if not line:
            continue
        parts = line.split()
        if len(parts) < 2:
            continue
        serial, state = parts[0], parts[1]
        model = serial
        for token in parts[2:]:
            if token.startswith("model:"):
                model = token.split(":", 1)[1]
                break
        if state == "device":
            ready.append((serial, model))
        else:
            other.append(f"{serial} ({state})")
    return ready, other


def print_header() -> None:
    print("=" * 64)
    print("  JEEBLI | جيبلي — Mobile Customer App Runner")
    print("=" * 64)


def print_no_device_help(other: list[str]) -> None:
    print("\n[ERROR] لا يوجد هاتف متصل وجاهز حالياً عبر USB / ADB.")
    if other:
        print(f"[INFO]  أجهزة بانتظار التفويض: {', '.join(other)}")
        print("        افتح قفل الهاتف واضغط (Allow USB Debugging / السماح دائماً).")
    else:
        print("        1) وصل الهاتف بالكمبيوتر بكابل USB.")
        print("        2) فعّل خيار (تصحيح أخطاء USB / USB Debugging) من خيارات المطور.")
        print("        3) اختر وضع (نقل الملفات / File Transfer) إذا ظهرت رسالة على الهاتف.")


def run_live(serial: str, env: dict[str, str]) -> int:
    print(f"\n[MOBILE] تشغيل التطبيق مباشرة مع التحديث الفوري (Hot Reload) على: {serial}")
    print("[MOBILE] لإيقاف التشغيل اضغط q أو Ctrl+C.\n")
    proc = subprocess.run(
        [str(FLUTTER_BAT), "run", "-d", serial],
        cwd=str(APP_DIR),
        env=env,
    )
    return proc.returncode


def build_install_launch(serial: str, env: dict[str, str]) -> int:
    print("\n[MOBILE] 1/3 جارٍ بناء نسخة APK...")
    gradlew = ANDROID_DIR / "gradlew.bat"
    rc = subprocess.run([str(gradlew), "assembleDebug"], cwd=str(ANDROID_DIR), env=env).returncode
    if rc != 0:
        print("[ERROR] فشل البناء عبر Gradle.")
        return rc

    if not APK_PATH.is_file():
        print(f"[ERROR] لم يتم العثور على ملف APK في: {APK_PATH}")
        return 1

    print(f"\n[MOBILE] 2/3 جارٍ تثبيت التطبيق على الهاتف ({serial})...")
    rc = subprocess.run([str(ADB_EXE), "-s", serial, "install", "-r", str(APK_PATH)], env=env).returncode
    if rc != 0:
        print("[ERROR] فشل التثبيت على الهاتف.")
        return rc

    return launch_installed(serial, env)


def launch_installed(serial: str, env: dict[str, str]) -> int:
    print(f"\n[MOBILE] فتح تطبيق جيبلي على الهاتف ({serial})...")
    subprocess.run([str(ADB_EXE), "-s", serial, "shell", "am", "force-stop", APP_ID], env=env)
    rc = subprocess.run(
        [str(ADB_EXE), "-s", serial, "shell", "am", "start", "-n", MAIN_ACTIVITY],
        env=env,
    ).returncode
    if rc == 0:
        print("[SUCCESS] تم تشغيل تطبيق جيبلي على هاتفك بنجاح!")
    return rc


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    parser = argparse.ArgumentParser(description="JEEBLI Mobile App Runner")
    parser.add_argument("--check", action="store_true", help="Verify tools & phone connection and exit")
    parser.add_argument("--run", action="store_true", help="Run flutter run with Hot Reload")
    parser.add_argument("--install", action="store_true", help="Build APK, install, and launch")
    parser.add_argument("--launch", action="store_true", help="Launch already installed app on phone")
    args = parser.parse_args()

    env = build_env()
    print_header()

    ok = True
    checks = [
        ("App Directory", APP_DIR.is_dir(), str(APP_DIR)),
        ("Flutter SDK  ", FLUTTER_BAT.is_file(), str(FLUTTER_BAT)),
        ("Android JDK  ", JAVA_HOME_DIR.is_dir(), str(JAVA_HOME_DIR)),
        ("Android ADB  ", ADB_EXE.is_file(), str(ADB_EXE)),
    ]
    for label, exists, path in checks:
        status = "OK" if exists else "MISSING"
        print(f"[CHECK] {label}: {status} ({path})")
        if not exists:
            ok = False

    ready_devices, other_devices = get_connected_devices(env)
    if ready_devices:
        for serial, model in ready_devices:
            print(f"[CHECK] Connected Phone: {model} [{serial}]")
    else:
        print("[CHECK] Connected Phone: None attached right now")

    if not ok:
        if not (args.check or args.run or args.install or args.launch):
            input("\nاضغط Enter للإغلاق...")
        return 1

    if args.check:
        print("[CHECK] Environment check passed.")
        return 0

    if not ready_devices:
        print_no_device_help(other_devices)
        if not (args.run or args.install or args.launch):
            input("\nاضغط Enter للإغلاق...")
        return 1

    serial, model = ready_devices[0]

    if args.run:
        return run_live(serial, env)
    if args.install:
        return build_install_launch(serial, env)
    if args.launch:
        return launch_installed(serial, env)

    # Interactive Menu (Double-Click Default)
    print(f"\nالهاتف المحدد: {model} [{serial}]")
    print("-" * 64)
    print("  [1] تشغيل مباشر مع التحديث التلقائي (flutter run - Hot Reload)")
    print("  [2] بناء وتثبيت آخر نسخة APK على الهاتف وفتحه")
    print("  [3] فتح التطبيق المثبت حالياً على الهاتف فوراً")
    print("-" * 64)
    choice = input("اختر رقماً [1 / 2 / 3] (أو اضغط Enter لاختيار 1): ").strip() or "1"

    if choice == "1":
        rc = run_live(serial, env)
    elif choice == "2":
        rc = build_install_launch(serial, env)
    elif choice == "3":
        rc = launch_installed(serial, env)
    else:
        print(f"[ERROR] خيار غير صحيح: {choice}")
        rc = 1

    input("\nانتهت العملية. اضغط Enter للإغلاق...")
    return rc


if __name__ == "__main__":
    sys.exit(main())
