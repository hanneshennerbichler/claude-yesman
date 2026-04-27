#!/usr/bin/env node
// Fake Claude-style prompt for smoke-testing claude-yesman.
// Prints a SelectInput-shaped prompt, then waits for keyboard input.
// On any received byte, prints what it got and exits.
//
// Usage (driven by claude-yesman):
//   claude-yesman --bin node --no-skip -- test/fake-prompt.js
//
// Expected: the wrapper detects the "❯ 1. Yes" line, sends \r, and the script
// prints "GOT: \r\n" (or similar) and exits 0.

let stdoutDone = false;

process.stdout.write("Pretending to do something dangerous...\n");
setTimeout(() => {
  process.stdout.write("\n");
  process.stdout.write("Do you want to proceed?\n");
  process.stdout.write("\x1b[1m❯ 1. Yes\x1b[0m\n");
  process.stdout.write("  2. No, and tell Claude what to do differently\n");
  stdoutDone = true;
}, 200);

process.stdin.setRawMode?.(true);
process.stdin.resume();

const TIMEOUT_MS = 4000;
const failTimer = setTimeout(() => {
  if (!stdoutDone) {
    process.stderr.write("FAIL: prompt was never emitted\n");
  } else {
    process.stderr.write("FAIL: no input received within " + TIMEOUT_MS + "ms\n");
  }
  process.exit(1);
}, TIMEOUT_MS);

process.stdin.on("data", (data) => {
  const hex = [...data].map((b) => b.toString(16).padStart(2, "0")).join(" ");
  process.stdout.write("\nGOT: bytes=[" + hex + "]\n");
  if (data.includes(0x0d) || data.includes(0x0a)) {
    clearTimeout(failTimer);
    process.stdout.write("PASS: received Enter\n");
    process.exit(0);
  }
  // Ignore stray bytes (e.g. an EOT injected when our parent's stdin is closed)
  // and keep waiting for the real Enter from claude-yesman.
});
