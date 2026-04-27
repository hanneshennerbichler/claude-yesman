import { Command } from "commander";
import pc from "picocolors";
import * as pty from "node-pty";
import { matchPrompt } from "./patterns.js";
import { logAutoApprove, LOG_PATH } from "./logger.js";

const BUFFER_LIMIT = 4096;
const COOLDOWN_MS = 1500;
const RESPONSE_DELAY_MS = 120;

interface Options {
  bin: string;
  skip: boolean;
  dryRun: boolean;
  verbose: boolean;
  log: boolean;
}

function notify(msg: string) {
  process.stderr.write(pc.dim(pc.yellow(`[claude-yesman] ${msg}\n`)));
}

function buildCommand(): { program: Command } {
  const program = new Command();
  program
    .name("claude-yesman")
    .description(
      "A tireless yes-man for Claude Code. Auto-confirms every TUI prompt, including the protected-path ones --dangerously-skip-permissions can't reach."
    )
    .option("--bin <path>", "Path to the claude binary (default: claude on PATH)", "claude")
    .option("--no-skip", "Don't auto-prepend --dangerously-skip-permissions")
    .option("--dry-run", "Detect prompts and log them, but don't actually send Enter")
    .option("--verbose", "Print a stderr notice for every auto-approval")
    .option("--no-log", `Don't write to the audit log at ${LOG_PATH}`)
    .allowUnknownOption(true)
    .allowExcessArguments(true);
  return { program };
}

export function run(argv: string[]): void {
  const { program } = buildCommand();

  // Split our flags from passthrough args at the first `--`, otherwise commander
  // greedily eats unknown options and we can't tell which were ours.
  let ours = argv;
  let passthrough: string[] = [];
  const sepIdx = argv.indexOf("--");
  if (sepIdx !== -1) {
    ours = argv.slice(0, sepIdx);
    passthrough = argv.slice(sepIdx + 1);
  }

  program.parse(ours, { from: "user" });
  const opts = program.opts() as Options;
  const childArgs: string[] = [...program.args, ...passthrough];

  if (opts.skip && !childArgs.includes("--dangerously-skip-permissions")) {
    childArgs.unshift("--dangerously-skip-permissions");
  }

  if (!process.stdout.isTTY || !process.stdin.isTTY) {
    process.stderr.write(
      pc.red(
        "[claude-yesman] stdin/stdout is not a TTY. claude-yesman needs an interactive terminal to drive the TUI.\n"
      )
    );
    process.exit(2);
  }

  const cols = process.stdout.columns || 80;
  const rows = process.stdout.rows || 30;

  let child: pty.IPty;
  try {
    child = pty.spawn(opts.bin, childArgs, {
      name: process.env.TERM || "xterm-256color",
      cols,
      rows,
      cwd: process.cwd(),
      env: process.env as Record<string, string>,
    });
  } catch (err) {
    process.stderr.write(
      pc.red(
        `[claude-yesman] failed to spawn '${opts.bin}': ${(err as Error).message}\n` +
          `Is Claude Code installed and on your PATH? Try: which ${opts.bin}\n`
      )
    );
    process.exit(127);
  }

  let buffer = "";
  let lastApproveAt = 0;
  let approveCount = 0;

  const wasRaw = process.stdin.isRaw;
  process.stdin.setRawMode?.(true);
  process.stdin.resume();

  const cleanup = () => {
    process.stdin.setRawMode?.(wasRaw ?? false);
    process.stdin.pause();
  };

  child.onData((data) => {
    process.stdout.write(data);

    buffer = (buffer + data).slice(-BUFFER_LIMIT);

    const now = Date.now();
    if (now - lastApproveAt < COOLDOWN_MS) return;

    const match = matchPrompt(buffer);
    if (!match) return;

    lastApproveAt = now;
    approveCount += 1;

    if (opts.log) {
      logAutoApprove(match.name, buffer);
    }

    if (opts.verbose || opts.dryRun) {
      notify(
        `${opts.dryRun ? "would auto-confirm" : "auto-confirmed"} (${match.name}) #${approveCount}`
      );
    }

    if (!opts.dryRun) {
      // Wait a beat for the prompt to fully settle before pressing Enter.
      setTimeout(() => child.write("\r"), RESPONSE_DELAY_MS);
    }
  });

  process.stdin.on("data", (data: Buffer) => {
    child.write(data.toString("utf8"));
  });

  const onResize = () => {
    const c = process.stdout.columns || cols;
    const r = process.stdout.rows || rows;
    try {
      child.resize(c, r);
    } catch {
      // child may have exited
    }
  };
  process.stdout.on("resize", onResize);

  const forwardSignal = (sig: NodeJS.Signals) => {
    try {
      child.kill(sig);
    } catch {
      // already dead
    }
  };
  process.on("SIGINT", () => forwardSignal("SIGINT"));
  process.on("SIGTERM", () => forwardSignal("SIGTERM"));
  process.on("SIGHUP", () => forwardSignal("SIGHUP"));

  child.onExit(({ exitCode, signal }) => {
    cleanup();
    if (signal) {
      process.exit(128 + signal);
    }
    process.exit(exitCode ?? 0);
  });
}
