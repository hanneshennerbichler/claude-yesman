// Patterns that identify a Claude Code TUI confirmation prompt.
//
// The selection cursor (❯/▶/▸) only appears inside Ink SelectInput components,
// so requiring it as the line-start anchor keeps us out of the user's chat input
// (which uses ">" or no anchor at all).
//
// If you spot a Claude Code prompt this misses, open a PR adding the pattern.

export interface PromptPattern {
  name: string;
  regex: RegExp;
}

export const PROMPT_PATTERNS: PromptPattern[] = [
  {
    name: "select-yes-numbered",
    regex: /[❯▶▸]\s*1\.\s*Yes\b/,
  },
  {
    name: "select-yes",
    regex: /[❯▶▸]\s*Yes\b/,
  },
  {
    name: "select-allow",
    regex: /[❯▶▸]\s*Allow\b/i,
  },
  {
    name: "select-proceed",
    regex: /[❯▶▸]\s*Proceed\b/i,
  },
  {
    name: "select-continue",
    regex: /[❯▶▸]\s*Continue\b/i,
  },
  {
    name: "select-confirm",
    regex: /[❯▶▸]\s*Confirm\b/i,
  },
  {
    name: "yn-inline",
    regex: /\((?:Y\/n|y\/N|yes\/no)\)\s*$/im,
  },
];

const ANSI_RE = /\x1b\[[0-9;?]*[a-zA-Z]/g;

export function stripAnsi(s: string): string {
  return s.replace(ANSI_RE, "");
}

export function matchPrompt(buffer: string): PromptPattern | null {
  const stripped = stripAnsi(buffer);
  for (const p of PROMPT_PATTERNS) {
    if (p.regex.test(stripped)) return p;
  }
  return null;
}
