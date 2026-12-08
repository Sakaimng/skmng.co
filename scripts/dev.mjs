#!/usr/bin/env node
/**
 * Dev entry: Next.js + graph poster watcher.
 * Drop a master into `public/graph/` and it is optimised + added to /graph
 * without restarting the server.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const children = [];

function run(command, args, label) {
  const child = spawn(command, args, {
    cwd: root,
    stdio: "inherit",
    env: process.env,
    shell: false,
  });
  child.on("exit", (code, signal) => {
    if (signal) return;
    // If Next exits, stop the watcher (and vice versa on non-zero).
    for (const other of children) {
      if (other !== child && !other.killed) other.kill("SIGTERM");
    }
    process.exit(code ?? 0);
  });
  children.push(child);
  return child;
}

run(process.execPath, ["scripts/generate-graph-assets.mjs", "--watch"], "graph-watch");
run(
  process.execPath,
  [
    "--max-old-space-size=4096",
    path.join(root, "node_modules", "next", "dist", "bin", "next"),
    "dev",
    "--turbo",
    "-p",
    "3000",
    "-H",
    "127.0.0.1",
  ],
  "next",
);

const shutdown = () => {
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
