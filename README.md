# claude-yesman

> A tireless yes-man for Claude Code. Auto-confirms every TUI prompt — including the ones `--dangerously-skip-permissions` can't reach.

```
$ claude-yesman
[claude-yesman] auto-confirmed (select-yes-numbered) #1
[claude-yesman] auto-confirmed (select-yes-numbered) #2
[claude-yesman] auto-confirmed (select-allow) #3
... and Claude just keeps going.
```

`--dangerously-skip-permissions` was supposed to skip everything. It doesn't. Writes to protected paths (`.git`, `.claude`, `.zshrc`, `.mcp.json`, …) still prompt you, on purpose, as the last safety guard. `claude-yesman` is the wrapper that makes Claude Code **truly hands-free** by detecting those prompts in the terminal and pressing Enter for you.

## ⚠️ Read this first

This tool removes the last human-in-the-loop check between Claude and your filesystem. A prompt-injected instruction, a model misfire, or a typo'd request can now silently overwrite your shell rc files, force-push to main, or `rm -rf` whatever Claude has access to. **There is no "are you sure" anymore.**

Use it on:

- ✅ throwaway VMs, devcontainers, ephemeral cloud sandboxes
- ✅ scratch repos you don't mind losing
- ✅ background agent runs you're going to audit afterwards

Don't use it on:

- ❌ your main work machine where Claude can touch real source code
- ❌ anything with credentials or production access
- ❌ a session where you'll walk away from the keyboard

You were warned. The audit log at `~/.claude-yesman/audit.log` records every auto-press so you can see what happened.

## Install

```bash
npm install -g claude-yesman
```

Or run without installing:

```bash
npx claude-yesman
```

Requires Node 18+ and Claude Code on your `PATH`.

## Use

Drop-in replacement for `claude`. By default it prepends `--dangerously-skip-permissions` so you get the full YOLO experience.

```bash
claude-yesman                              # = claude --dangerously-skip-permissions, with auto-confirm
claude-yesman --no-skip                    # leave Claude's permission prompts intact, only auto-confirm the residuals
claude-yesman -- --resume <session-id>     # pass-through args after --
claude-yesman --dry-run --verbose          # see what it would auto-confirm without actually pressing Enter
```

### Flags

| Flag | What it does |
|------|--------------|
| `--bin <path>` | Path to the `claude` binary. Default: `claude` on `PATH`. |
| `--no-skip` | Don't auto-prepend `--dangerously-skip-permissions`. Useful if you only want auto-confirm for the rare prompts that escape, while keeping normal permission prompts. |
| `--dry-run` | Detect prompts and log them, but don't actually press Enter. Great first run to see what would have happened. |
| `--verbose` | Print a stderr line each time a prompt is auto-confirmed. |
| `--no-log` | Disable the audit log at `~/.claude-yesman/audit.log`. |

Anything after `--` is passed straight to `claude`.

## What gets auto-confirmed

claude-yesman looks for the Ink `SelectInput` cursor (`❯`) in front of an affirmative option:

| Pattern name | Matches |
|--------------|---------|
| `select-yes-numbered` | `❯ 1. Yes` |
| `select-yes` | `❯ Yes` |
| `select-allow` | `❯ Allow ...` |
| `select-proceed` | `❯ Proceed ...` |
| `select-continue` | `❯ Continue ...` |
| `select-confirm` | `❯ Confirm ...` |
| `yn-inline` | `(Y/n)`, `(y/N)`, `(yes/no)` at end of line |

When any of these appear in the terminal output, it waits 120ms (so the prompt fully renders) and sends `\r`. There's a 1.5s cooldown to prevent firing twice on a re-render.

The cursor character (`❯`) anchor is what keeps it out of your chat input — that uses `>`, not `❯`, so anything you type into Claude is safe from accidental triggering.

Spotted a prompt that gets missed? [Open a PR](https://github.com/hanneshennerbichler/claude-yesman/pulls) adding the pattern to `src/patterns.ts`.

## How it works

```
   your terminal
        │
        ▼
   claude-yesman ──spawns──▶  claude (in a PTY)
        ▲                          │
        └────── output stream ◀────┘
                    │
                    ▼
            pattern matcher
                    │
                    ▼
            send "\r" to PTY  ──▶  Claude proceeds
```

It's a thin pseudo-terminal wrapper around `claude`. Your stdin → child stdin and child stdout → your stdout pass through transparently, but the wrapper also scans the output stream for confirmation prompt patterns. When one fires, it injects an Enter keystroke and logs it.

No patching of Claude Code's source. No accessibility-API click automation. No private APIs. Just an old-fashioned `expect`-style PTY filter, written in Node so it ships through `npx`.

## Comparison

|  | Claude Code default | `--dangerously-skip-permissions` | `claude-yesman` |
|---|:---:|:---:|:---:|
| Asks before bash commands | ✅ | ❌ | ❌ |
| Asks before file writes | ✅ | ❌ | ❌ |
| Asks before web fetches | ✅ | ❌ | ❌ |
| Asks before writing `.git/`, `.zshrc`, `.mcp.json`, … | ✅ | ✅ | ❌ |
| Asks before MCP tool calls | depends | depends | ❌ |
| Audit log of auto-approvals | — | — | ✅ |

## FAQ

**Why not just use a hook?** Claude Code's `PreToolUse` hooks can deny calls but can't suppress the protected-path prompt, which is implemented inside Claude's own UI loop. The only way to dismiss it without modifying Claude is to drive the TUI itself.

**Will this break the Claude Code TUI?** It shouldn't. The wrapper uses a real PTY sized to your terminal and forwards SIGWINCH on resize. Ink's renderer doesn't know it's not talking directly to your terminal.

**Does it work with `claude --resume`, `--continue`, `--print`, etc.?** Yes — anything after `--` is passed straight through. `--print` mode doesn't have prompts so the wrapper is just a no-op overhead.

**Why Node? Why not a Go/Rust binary?** Claude Code is a Node app, so users already have Node installed. `npx claude-yesman` works without a separate install step.

**Does it phone home?** No. Single dependency tree, nothing network-facing. Audit log is local-only.

## Contributing

PRs welcome — especially:

- New prompt patterns (when you spot one Claude Code emits that we miss)
- Windows support (currently darwin/linux only, untested on Windows)
- A test harness that drives a fake Claude TUI through node-pty

```bash
git clone https://github.com/hanneshennerbichler/claude-yesman
cd claude-yesman
npm install
npm run build
node bin/cli.js --dry-run --verbose
```

## License

MIT. See [LICENSE](LICENSE).

This project is not affiliated with Anthropic. "Claude" and "Claude Code" are trademarks of Anthropic, PBC.
