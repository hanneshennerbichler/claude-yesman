#!/usr/bin/env node
// node-pty ships a `spawn-helper` binary that some npm versions extract without
// the executable bit, which causes posix_spawnp to fail at runtime with a
// useless error. This script restores +x on every prebuilt spawn-helper.
//
// Safe to run repeatedly. Silent unless something looks wrong.

import { chmodSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const prebuilds = join(here, "..", "node_modules", "node-pty", "prebuilds");

if (!existsSync(prebuilds)) process.exit(0);

for (const platform of readdirSync(prebuilds)) {
  const helper = join(prebuilds, platform, "spawn-helper");
  if (!existsSync(helper)) continue;
  try {
    const mode = statSync(helper).mode;
    if ((mode & 0o111) === 0) {
      chmodSync(helper, mode | 0o755);
    }
  } catch {
    // ignore — best effort
  }
}
