import { groups, tickerKey, watchlistKeys } from "./discovery.js";
import { explain, legend, price } from "./insights.js";
import { formatReport } from "./recommend.js";

export function sampleReport() {
  const rows = [
    { symbol: "DEMO", chartScore: 0.36, atr: 2, tone: "bullish", indicators: "RSI(14) 61 · MACD 1.4 vs signal 1.1 · SMA20 $101 · SMA50 $99", kind: "etf", stance: "GO LONG", price: 102, buyAt: 100, sellAt: 108,
      chart: "Uptrend near support", news: "News: positive fund flows." },
    { symbol: "TEST", chartScore: 0.04, support: 49, resistance: 54, tone: "unavailable", indicators: "RSI(14) 52 · MACD 0.02 vs signal 0.01 · SMA20 $51 · SMA50 $50", kind: "stock", stance: "WAIT", price: 51, buyAt: 49, sellAt: 54,
      chart: "Mixed momentum", news: "News: no recent headlines." },
    { symbol: "MOCK", chartScore: -0.32, atr: 1.5, tone: "bearish", indicators: "RSI(14) 40 · MACD -1 vs signal -0.6 · SMA20 $75 · SMA50 $77", kind: "stock", stance: "GO SHORT", price: 74, buyAt: 70, sellAt: 76,
      chart: "Downtrend near resistance", news: "News: weaker outlook." },
  ];
  const discovery = {
    watch: [{symbol:"EARLY", name:"Example Financial Fund", type:"ETF/ETP", price:31, change:1.23, direction:"Bullish", reward:1.83, relative:2.5, emerging:true, reason:"No valid 1:2 risk/reward setup"}, {symbol:"DEMOX", name:"Example Industries", type:"Equity", price:12, change:-3, direction:"Neutral", unusual:true, relative:6.3, reason:"Neutral chart signal"}],
    summary: "Fictional scan · 1 selection",
    rows: [{ ...rows[0], symbol: "IDEA", group: groups[2], kind: "stock",
      chart: "Near the prior high", indicators: rows[0].indicators + " · Volume 1.8× average" }],
  };
  return { rows, skipped: [], discovery, text: "[SAMPLE · fictional data] " + formatReport(rows) };
}

function escape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function context(r) {
  if (!r.name) return "";
  const change = Number.isFinite(r.change) ? (r.change >= 0 ? "+" : "") + r.change.toFixed(2) + "%" : "—";
  return r.name + " · " + r.type + " · $" + price(r.price) + " · " + change + " · " + r.direction +
    (Number.isFinite(r.reward) ? " · Risk/reward 1:" + r.reward.toFixed(2) : " · No active setup");
}

function signalStyle(signal) {
  if (signal === "Bullish" || signal === "GO LONG") return { color: "#def5ec", marker: "🟢" };
  if (signal === "Bearish" || signal === "GO SHORT") return { color: "#ffeaea", marker: "🔴" };
  return { color: "#fff4d6", marker: "🟡" };
}

function monitorRow(r) {
  const { color, marker } = signalStyle(r.direction);
  const label = r.symbol + " (" + r.relative.toFixed(2) + "×)" + (r.unusual ? " · Unusual volume" : "");
  const detail = context(r);
  const news = r.unusual ? (r.news ? "Recent coverage: " + r.news : "No confirmed catalyst") : "";
  return {
    text: [marker + " " + label, detail, news].filter(Boolean).join("\n"),
    html: '<div style="margin-bottom:8px;padding:10px 12px;background:' + color + ';color:#163344">' +
      '<b>' + escape(label) + '</b><br>' + escape(detail) +
      (news ? '<br><small>' + escape(news) + '</small>' : '') + '</div>',
  };
}

export function render({ rows, skipped, text, discovery, ai }) {
  const title = text.split("\n")[0];
  const lines = [title];
  let html = '<div style="max-width:640px;font:16px/1.5 Arial;color:#163344"><h2>Stock &amp; ETF watchlist</h2><p>' + escape(title) + '</p>';
  function commentary(message) {
    lines.push("", message);
    html += '<div style="padding:12px;background:#eef3fa;border-left:3px solid #356395">' +
      escape(message).replaceAll("\n","<br>") + "</div>";
  }
  if (ai) commentary(ai.message);
  function section(label, group) {
    if (!group.length) return;
    lines.push("", label);
    html += '<h3 style="background:#163344;color:white;padding:8px">' + label + '</h3>';
    for (const r of group) {
      const { header, why, levels } = explain(r);
      const detail = r.context ? (r.context.unusual ? "Unusual volume · " : "") + context(r.context) : "";
      const { color, marker } = signalStyle(r.stance);
      html += '<div style="margin-bottom:18px"><div style="padding:8px;background:' + color + '"><b>' +
        escape(header) + '</b><br>' + (detail ? escape(detail) + '<br>' : '') + escape(levels) + '</div><p><b>Why?</b> ' +
        escape(why + " " + r.chart) + '</p>' + escape(r.indicators) + '<br>' + escape(r.news) + '</div>';
      lines.push("", r.group ? marker + " " + header : header, ...(detail ? [detail] : []), levels, why + " " + r.chart, r.indicators + " · News " + r.tone);
      if (r.ai) commentary("AI view · "+r.ai.sentiment+" · "+r.ai.reason+
        (r.ai.risk ? "\nAI risk · "+r.ai.risk : ""));
    }
  }
  section("My watchlist · ETFs", rows.filter(r => r.kind === "etf"));
  section("My watchlist · Stocks", rows.filter(r => r.kind === "stock"));
  if (skipped.length) {
    const missing = "Unavailable: " + skipped.join(", ");
    lines.push(missing);
    html += "<p>" + escape(missing) + "</p>";
  }
  if (discovery) {
    const seen = watchlistKeys({ rows, skipped });
    const unique = ({ symbol }) => {
      const key = tickerKey(symbol);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    };
    const selected = discovery.rows.filter(unique);
    const summary = discovery.summary.replace(/\d+ selections?\b/, selected.length + (selected.length === 1 ? " selection" : " selections"));
    discovery = { ...discovery, summary, rows: selected, watch: discovery.watch?.filter(unique) };
    lines.push("", "Market discovery", discovery.summary);
    html += "<h2>Market discovery</h2><p>" + escape(discovery.summary) + "</p>";
    if (discovery.rows.length || discovery.watch) {
      const strong = "Strong Opportunities (" + discovery.rows.length + ")";
      lines.push("", strong);
      html += "<h3>" + strong + "</h3>";
      if (!discovery.rows.length) {
        lines.push("No qualifying tickers.");
        html += "<p>No qualifying tickers.</p>";
      }
    }
    for (const label of groups) section(label, discovery.rows.filter(r => r.group === label));
    for (const emerging of [true, false]) {
      if (!discovery.watch) break;
      const watch = discovery.watch.filter(r => Boolean(r.emerging) === emerging);
      const cap = discovery.cfg?.watchLimit ?? 50;
      const heading = (emerging ? "Emerging Opportunities" : "Stocks to Watch") + " (" + watch.length + ")";
      const note = watch.length ? "Monitor only · volume vs prior 20-session average volume" +
        (watch.length > cap ? " · showing top " + cap + " of " + watch.length : "") : "No qualifying tickers.";
      lines.push("", heading, note);
      html += "<h3>" + heading + "</h3><p>" + note + "</p>";
      const reasons = new Map();
      for (const item of watch.slice(0, cap)) {
        const { reason } = item;
        if (!reasons.has(reason)) reasons.set(reason, []);
        reasons.get(reason).push(monitorRow(item));
      }
      for (const [reason, tickers] of reasons) {
        const next = reason.startsWith("No valid") ? "Recheck when reward meets the minimum relative to risk." :
          reason.startsWith("Neutral") ? "Watch for a chart score outside the neutral range." :
          reason.startsWith("RSI") ? "Compare RSI with 50, MACD with its signal line and the closing price with SMA20." :
          reason === "Conflicting news" ? "Recheck after headline sentiment changes." : "";
        const heading = reason + (next ? " · " + next : "");
        lines.push("", heading, ...tickers.map(t => t.text));
        html += "<p><b>" + escape(heading) + "</b></p>" + tickers.map(t => t.html).join("");
      }
    }
  }
  html += "<h3>Signal guide</h3>" + legend.map(line => "<p>" + escape(line) + "</p>").join("") + "</div>";
  lines.push("", "Signal guide", ...legend);
  return { html, telegram: lines.join("\n") };
}

export async function sendTelegram(token, chat, text, request = fetch) {
  if (!/^[0-9]+:[\w-]+$/.test(token)) throw new Error("Invalid Telegram token");
  // Keep the closing reference together when a long report spans messages.
  const guide = text.lastIndexOf("\nSignal guide\n");
  const chars = Array.from(text);
  let beforeGuide = guide < 0 ? -1 : Array.from(text.slice(0, guide + 1)).length;
  while (chars.length) {
    const boundary = chars.length > 2000 ? chars.lastIndexOf("\n", 1999) : -1;
    const limit = boundary > 0 ? boundary + 1 : 2000;
    const split = chars.length > 2000 && beforeGuide > 0 && beforeGuide < limit;
    const size = split ? beforeGuide : limit;
    const part = chars.splice(0, size).join("");
    beforeGuide -= size;
    const response = await request("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: part }),
    });
    if (!response.ok || !(await response.json()).ok) throw new Error("Telegram rejected message");
    if (chars.length) await new Promise(resolve => setTimeout(resolve, 1100));
  }
}
