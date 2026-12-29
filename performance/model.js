import { alignment } from "../trading_bot/alignment.js";
import { riskPlan } from "../trading_bot/insights.js";
import { tickerKey } from "../trading_bot/discovery.js";
import { easternDate } from "../trading_bot/market/calendar.js";

export function policy(env) {
  const days = (key, fallback) => {
    const value = Number(env[key] || fallback);
    if (!Number.isInteger(value) || value < 1 || value > 60) throw Error(key);
    return value;
  };
  const benchmark = (env.BENCHMARK_SYMBOL || "SPY").trim().toUpperCase();
  if (!/^[A-Z][A-Z.-]{0,9}$/.test(benchmark)) throw Error("benchmark");
  for (const key of ["TRACK_WATCHLIST","TRACK_DISCOVERY","ENABLE_WEEKLY_REPORT","ENABLE_PERFORMANCE_TRACKING"])
    if (env[key] && !["true","false"].includes(env[key])) throw Error(key);
  return { benchmark, hold:days("MAX_HOLDING_DAYS",10), wait:days("ENTRY_EXPIRY_DAYS",3) };
}

export function capture(records, report, now, env) {
  const rules = policy(env);
  const date = easternDate(now);
  const blocked = new Set(records.filter(r => !r.end || r.date === date).map(r => tickerKey(r.symbol)));
  for (const [source, rows] of [["Watchlist",report.rows],["Discovery",report.discovery?.rows || []]]) {
    if (env["TRACK_"+source.toUpperCase()] === "false") continue;
    for (const row of rows) {
      if (!["GO LONG","GO SHORT"].includes(row.stance) || blocked.has(tickerKey(row.symbol))) continue;
      const plan = riskPlan(row);
      const {symbol,stance,indicators,tone,chartScore,kind,price} = row;
      records.push({alignment:alignment(stance,row.ai?.sentiment),symbol,stance,source,date,issued:now.toISOString(),kind,price,indicators,tone,
        ...(report.ai?.provider && {aiProvider:report.ai.provider,aiModel:report.ai.model,
          aiMarket:report.ai.market,aiSentiment:row.ai?.sentiment}),
        strength:Math.round(Math.abs(chartScore)*100), ...plan,...rules,
        status:plan ? "Pending" : "Invalid plan", ...(!plan && {end:date}), sessions:0, held:0});
      blocked.add(tickerKey(symbol));
    }
  }
}

// Use regular-session five-minute bars. A touch within a bar has no precise timestamp.
export function evaluate(r, date, bars, benchmark) {
  if (r.end || date < r.date || r.last >= date) return;
  const eligible = bars.filter(b => Date.parse(b.t) >= Date.parse(r.issued));
  r.last = date;
  const finish = status => Object.assign(r,{status,end:date});
  if (!eligible.length) return finish("Missing data");
  r.sessions++;
  const side = r.stance === "GO LONG" ? 1 : -1;
  const exit = (status,b,value,atOpen=false) => {
    finish(status);
    r.exitBar = b.t;
    r.exit = value;
    r.result = side * (value / r.fill - 1) * 100;
    const ref = benchmark.get(b.t)?.[atOpen ? "o" : "c"];
    if (ref && r.reference) r.market = (ref / r.reference - 1)*100;
  };
  for (const b of eligible) {
    const low = side === 1 ? b.l : b.h;
    const high = side === 1 ? b.h : b.l;
    const stop = side*(low-r.stop)<=0;
    const target = side*(high-r.target)>=0;
    if (r.status === "Pending") {
      if (side*(low-r.entry)>0) continue;
      const openFill = side*(b.o-r.entry)<=0;
      if (openFill && side*(b.o-r.stop)<=0) return finish("Gap skipped");
      r.fill = openFill ? b.o : r.entry;
      r.entryBar = b.t;
      r.reference = benchmark.get(b.t)?.o;
      r.status = "Active";
      if (!openFill && target) return finish("Ambiguous");
    } else {
      if (side*(b.o-r.stop)<=0) return exit("Stop hit",b,b.o,true);
      if (side*(b.o-r.target)>=0) return exit("Target hit",b,b.o,true);
    }
    if (target && stop) return finish("Ambiguous");
    if (stop) return exit("Stop hit",b,r.stop);
    if (target) return exit("Target hit",b,r.target);
  }
  if (r.status === "Pending") {
    if (r.sessions >= r.wait) finish("Expired");
  } else if (++r.held >= r.hold) exit("Timed exit",eligible.at(-1),eligible.at(-1).c);
}

const pct = value => Number.isFinite(value) ? value.toFixed(2)+"%" : "—";
const mean = (list,key) => list.reduce((sum,r)=>sum+r[key],0)/list.length;
export function summary(records, date) {
  const monday = new Date(date);
  monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
  const start = monday.toISOString().slice(0,10);
  const week = d => d >= start && d <= date;
  const ended = records.filter(r=>week(r.end));
  const closed = ended.filter(r=>Number.isFinite(r.result)).sort((a,b)=>b.result-a.result);
  const count = status => [...ended,...records.filter(r=>!r.end)].filter(r=>r.status===status).length;
  const lines = ["Weekly simulated results · "+start+" to "+date,
    "New recommendations "+records.filter(r=>week(r.date)).length+" · Entries "+records.filter(r=>r.entryBar && week(easternDate(new Date(r.entryBar)))).length,
    "Open now · Pending "+count("Pending")+" · Active "+count("Active"),
    ...["Target hit","Stop hit","Timed exit","Expired","Gap skipped","Ambiguous","Missing data","Invalid plan"].map(s=>s+" "+count(s)),
    "Closed "+closed.length+" · Wins "+pct(100*closed.filter(r=>r.result>0).length/closed.length)+" · Mean "+pct(mean(closed,"result"))];
  if (closed.length) {
    for (const [label,r] of [["Best",closed[0]],["Worst",closed.at(-1)]])
      lines.push(label+" · "+r.symbol+" "+pct(r.result));
    for (const group of [r=>r.source,r=>r.stance,r=>"Strength "+(r.strength<30?"<30":r.strength<60?"30–59":"60+")]) {
      for (const [label,list] of Object.entries(Object.groupBy(closed,group)))
        lines.push(label+" ("+list.length+") · "+pct(mean(list,"result")));
    }
    if (closed.some(r=>r.aiSentiment || r.alignment)) {
      lines.push("AI commentary · Same simulated signals, grouped by agreement");
      const group = r=>r.alignment || alignment(r.stance,r.aiSentiment);
      for (const [label,list] of Object.entries(Object.groupBy(closed,group))) {
        const wins = list.filter(r=>r.result>0).length;
        lines.push(label+" ("+list.length+") · Wins "+pct(100*wins/list.length)+" · Mean "+pct(mean(list,"result")));
      }
    }
    for (const [symbol,list] of Object.entries(Object.groupBy(closed,r=>r.benchmark))) {
      const matched = list.filter(r=>Number.isFinite(r.market));
      lines.push("Matched "+matched.length+"/"+list.length+" · Signals "+pct(mean(matched,"result"))+" vs "+symbol+" "+pct(mean(matched,"market")));
    }
  }
  lines.push("Gross simulated price returns, no costs. Wins are positive closed returns. Benchmark uses matching bar boundaries. Unresolved outcomes excluded.");
  return lines.join("\n");
}
