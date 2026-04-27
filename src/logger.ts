import { appendFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const LOG_DIR = join(homedir(), ".claude-yesman");
const LOG_FILE = join(LOG_DIR, "audit.log");

let initialized = false;

function ensureDir() {
  if (initialized) return;
  mkdirSync(LOG_DIR, { recursive: true });
  initialized = true;
}

export function logAutoApprove(pattern: string, context: string) {
  ensureDir();
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    pattern,
    context: context.slice(-400),
  });
  appendFileSync(LOG_FILE, line + "\n");
}

export const LOG_PATH = LOG_FILE;
