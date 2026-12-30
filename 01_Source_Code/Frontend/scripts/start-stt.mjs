import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const frontendDir = process.cwd();
const sttDir = path.resolve(frontendDir, "..", "Backend", "stt-server");
const isWin = process.platform === "win32";
const venvPython = isWin
  ? path.join(sttDir, ".venv", "Scripts", "python.exe")
  : path.join(sttDir, ".venv", "bin", "python");

if (!fs.existsSync(venvPython)) {
  console.warn(
    [
      "",
      "[stt] Local Whisper virtual environment not found at:",
      `[stt]   ${venvPython}`,
      "[stt] Voice transcription (STT) will stay disabled while the web app runs.",
      "[stt] To enable local Whisper STT, run:",
      isWin
        ? "[stt]   python -m venv ..\\Backend\\stt-server\\.venv && ..\\Backend\\stt-server\\.venv\\Scripts\\pip install -r ..\\Backend\\stt-server\\requirements.txt"
        : "[stt]   python3 -m venv ../Backend/stt-server/.venv && ../Backend/stt-server/.venv/bin/pip install -r ../Backend/stt-server/requirements.txt",
      "",
    ].join("\n"),
  );
  // Exit cleanly so `concurrently --kill-others` does NOT kill the web server when STT venv is absent.
  process.exit(0);
}

const args = ["-m", "uvicorn", "app:app", "--host", "127.0.0.1", "--port", "8001"];
const child = spawn(venvPython, args, {
  cwd: sttDir,
  stdio: "inherit",
  env: { ...process.env },
});

const stopChild = (signal) => {
  if (child.exitCode === null && !child.killed) {
    try {
      child.kill(signal);
    } catch {
      // ignore if already stopped
    }
  }
};

process.on("SIGINT", () => {
  stopChild("SIGINT");
});
process.on("SIGTERM", () => {
  stopChild("SIGTERM");
});

child.on("error", (err) => {
  console.error(`[stt] Failed to launch Whisper STT server: ${err.message}`);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.exit(0);
  }
  process.exit(code ?? 0);
});
