import { groups } from "./discovery.js";
import { explain, legend } from "./insights.js";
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
    summary: "Fictional scan · 1 selection",
    rows: [{ ...rows[0], symbol: "IDEA", group: groups[2], kind: "stock",
      chart: "Near the prior high", indicators: rows[0].indicators + " · Volume 1.8× average" }],
  };
  return { rows, skipped: [], discovery, text: "[SAMPLE · fictional data] " + formatReport(rows) };
}

function escape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function render({ rows, skipped, text, discovery }) {
  const title = text.split("\n")[0];
  const lines = [title];
  let html = '<div style="max-width:640px;font:16px/1.5 Arial;color:#163344"><h2>Stock &amp; ETF watchlist</h2><p>' + escape(title) + '</p>';
  function section(label, group) {
    if (!group.length) return;
    lines.push("", label);
    html += '<h3 style="background:#163344;color:white;padding:8px">' + label + '</h3>';
    for (const r of group) {
      const { header, why, levels } = explain(r);
      const color = r.stance === "WAIT" ? "#fff4d6" : r.stance === "GO SHORT" ? "#ffeaea" : "#def5ec";
      html += '<div style="margin-bottom:18px"><div style="padding:8px;background:' + color + '"><b>' +
        escape(header) + '</b><br>' + escape(levels) + '</div><p><b>Why?</b> ' +
        escape(why + " " + r.chart) + '</p>' + escape(r.indicators) + '<br>' + escape(r.news) + '</div>';
      lines.push("", header, levels, why + " " + r.chart, r.indicators + " · News " + r.tone);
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
    lines.push("", "Market discovery", discovery.summary);
    html += "<h2>Market discovery</h2><p>" + escape(discovery.summary) + "</p>";
    for (const label of groups) section(label, discovery.rows.filter(r => r.group === label));
  }
  html += "<h3>Signal guide</h3>" + legend.map(line => "<p>" + escape(line) + "</p>").join("") + "</div>";
  lines.push("", "Signal guide", ...legend);
  return { html, telegram: lines.join("\n") };
}

export async function sendTelegram(token, chat, text, request = fetch) {
  if (!/^[0-9]+:[\w-]+$/.test(token)) throw new Error("Invalid Telegram token");
  const chars = Array.from(text);
  while (chars.length) {
    const boundary = chars.length > 2000 ? chars.lastIndexOf("\n", 1999) : -1;
    const part = chars.splice(0, boundary > 0 ? boundary + 1 : 2000).join("");
    const response = await request("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: part }),
    });
    if (!response.ok || !(await response.json()).ok) throw new Error("Telegram rejected message");
    if (chars.length) await new Promise(resolve => setTimeout(resolve, 1100));
  }
}
