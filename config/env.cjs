/**
 * Minimal .env loader, dependency-free.
 *
 * Next.js loads .env.local by itself, but the keeper scripts and the devnet
 * tests run under plain Node and would otherwise see none of it. Values
 * already in the environment always win, so an explicit
 * `PYTH_HERMES_API_KEY=... node keeper/...` overrides the file.
 */
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const FILES = [".env.local", ".env"];

function parse(text) {
  const out = {};
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const i = line.indexOf("=");
    const key = line.slice(0, i).trim();
    let value = line.slice(i + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) out[key] = value;
  }
  return out;
}

let loaded = false;

function loadEnv() {
  if (loaded) return;
  loaded = true;
  for (const file of FILES) {
    const full = path.join(ROOT, file);
    if (!fs.existsSync(full)) continue;
    const vars = parse(fs.readFileSync(full, "utf8"));
    for (const [k, v] of Object.entries(vars)) {
      if (process.env[k] === undefined) process.env[k] = v;
    }
  }
}

module.exports = { loadEnv };
