// Optional local command. Only create missing, non-sensitive repository variables.
import { execFileSync } from "node:child_process";
import { settings } from "./trading_bot/settings.js";

const repo = process.argv[2];
if (!/^[\w.-]+\/[\w.-]+$/.test(repo || "")) {
  console.error("Usage: node init-variables.js OWNER/REPO");
  process.exit(1);
}
const gh = (...args) => execFileSync("gh", args, { encoding:"utf8" });
const target = gh("repo","view",repo,"--json","nameWithOwner","--jq",".nameWithOwner").trim();
if (target.toLowerCase() !== repo.toLowerCase()) throw new Error("Unexpected repository");
const endpoint = "repos/" + target + "/actions/variables";
const existing = new Set(gh("api", endpoint, "--paginate", "--jq", ".variables[].name").trim().split("\n"));
for (const [name, value] of Object.entries(settingsDefaults())) {
  if (existing.has(name)) continue;
  gh("api", endpoint, "-X", "POST", "-f", "name=" + name, "-f", "value=" + value);
  console.log("Created", name);
}

function settingsDefaults() {
  const result = {};
  settings({}, result);
  // Schedule opt-in and SMTP port remain explicit to avoid changing existing behavior.
  return result;
}
