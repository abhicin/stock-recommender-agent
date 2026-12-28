import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { watchItems, recommend } from "../index.js";
const home = mkdtempSync(join(tmpdir(),"stock-test-"));
function cli(...args) {
  return spawnSync(process.execPath, ["bin/stock-agent.js", ...args], {
    encoding:"utf8", env:{HOME:home,USERPROFILE:home},timeout:5000,
  });
}
test("preview and help work without credentials", () => {
  assert.match(cli().stdout,/stock-agent init/);
  const preview = cli("preview").stdout;
  assert.match(preview,/fictional/);
  assert.doesNotMatch(preview,/<pre>|<b>/);
  assert.equal(cli("--version").stdout.trim(),JSON.parse(readFileSync("package.json")).version);
  assert.equal(cli("scan").status,1);
  assert.equal(cli("test-telegram").status,1);
  assert.equal(cli("test-email").status,1);
});
test("configuration errors never echo private data", () => {
  const file = cli("config").stdout.trim();
  assert.ok(file.startsWith(home));
  writeFileSync(join(home,".stock-agent"),"private-example");
  const result = cli("recommend");
  assert.equal(result.status,1);
  assert.doesNotMatch(result.stdout+result.stderr,/private-example/);
});
test("SDK normalizes symbols, de-duplicates share classes and rejects empty inputs",async () => {
  assert.deepEqual(watchItems(["brk-b","BRK.B",{symbol:"spy",kind:"etf"}]),
    [{symbol:"BRK.B",kind:"stock"},{symbol:"SPY",kind:"etf"}]);
  await assert.rejects(recommend([]),/empty/);
  await assert.rejects(recommend(["../../data"]),/Invalid/);
});
