import {storage,update} from "./tracker.js";
import {policy} from "./model.js";
import {easternDate,previousSession} from "../trading_bot/market/calendar.js";

const env = process.env;
let step = "daily schedule and performance variables";
try {
  policy(env);
  if (env.DAILY_ENABLED !== "true" || env.ENABLE_PERFORMANCE_TRACKING !== "true" ||
      env.ENABLE_WEEKLY_REPORT !== "true" ||
      (env.MORNING === "false" && env.CLOSE === "false") ||
      (env.TRACK_WATCHLIST === "false" && env.TRACK_DISCOVERY === "false")) throw Error();
  console.log("Daily schedule, tracking and weekly reporting enabled.");
} catch {
  console.log("::error::Check " + step);
  process.exitCode = 1;
}
try {
  step = "PERFORMANCE_TOKEN secret";
  if (!env.PERFORMANCE_TOKEN) throw Error();
  step = "private repository access and history format";
  const store = await storage(env,async (url,options)=>{
    const res = await fetch(url,options);
    if (!res.ok && !(res.status===404 && options.method!=="PUT" && url.includes("/contents/"))) console.log("Storage "+(url.includes("/contents/") ? "file" : "repository")+" HTTP "+res.status);
    if (res.ok && !url.includes("/contents/")) {
      const meta = await res.clone().json();
      if (!meta.private || meta.visibility !== "private") throw Error();
      console.log("Private repository metadata verified.");
    }
    return res;
  });
  console.log("Private repository access verified.");
  if (!store.exists) {
    step = "initializing empty history (Contents read and write required)";
    await store.save();
    step = "reading back private history";
    if (!(await storage(env)).exists) throw Error();
    console.log("Empty history created and read back.");
  } else console.log("Existing history readable. No changes made.");
} catch {
  console.log("::error::Check " + step);
  process.exitCode = 1;
}
try {
  step = "benchmark and tracking settings";
  const rules = policy(env);
  step = "Alpaca trading calendar";
  const now = new Date();
  const date = await previousSession(easternDate(now));
  step = "Alpaca five-minute SIP bars for benchmark";
  const probe = { ...rules, date, symbol:rules.benchmark, issued:date+"T12:00:00Z",
    status:"Pending",stance:"GO LONG",entry:0,sessions:0 };
  await update([probe],now,env);
  if (probe.sessions !== 1 || probe.last !== date) throw Error();
  console.log("Alpaca calendar and five-minute benchmark bars verified. No messages sent.");
} catch {
  console.log("::error::Check " + step);
  process.exitCode = 1;
}
