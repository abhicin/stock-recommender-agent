import {execFileSync} from "node:child_process";
const repo = process.argv[2];
if (!/^[\w-]+\/[\w-]+$/.test(repo||"")) throw Error("Pass OWNER/PRIVATE-REPO");
const {records} = JSON.parse(execFileSync("gh",["api","repos/"+repo+"/contents/performance.json","-H","Accept: application/vnd.github.raw+json"],{maxBuffer:50000000}));
const fields = [...new Set(records.flatMap(Object.keys))];
function cell(value) {
  let s = String(value ?? "");
  if (typeof value === "string" && /^\s*[=+@-]/.test(s)) s = "'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
console.log(fields.join(","));
for (const record of records) console.log(fields.map(key=>cell(record[key])).join(","));
