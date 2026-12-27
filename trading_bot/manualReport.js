import { formatReport } from "./recommend.js";

export function sampleReport() {
  const rows = [
    { symbol: "DEMO", kind: "etf", stance: "GO LONG", price: 102, buyAt: 100, sellAt: 108,
      chart: "Uptrend near support", news: "News: positive fund flows." },
    { symbol: "TEST", kind: "stock", stance: "WAIT", price: 51, buyAt: 49, sellAt: 54,
      chart: "Mixed momentum", news: "News: no recent headlines." },
    { symbol: "MOCK", kind: "stock", stance: "GO SHORT", price: 74, buyAt: 70, sellAt: 76,
      chart: "Downtrend near resistance", news: "News: weaker outlook." },
  ];
  return { rows, skipped: [], text: "[SAMPLE · fictional data] " + formatReport(rows) };
}

function escape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function render({ rows, skipped, text }) {
  const title = text.split("\n")[0];
  const note = "Daily levels in USD. WAIT means observe only. For shorts, sell first and buy to cover.";
  const missing = skipped.length ? "Unavailable: " + skipped.join(", ") : "";
  const lines = [title, note];
  let html = '<div style="max-width:620px;font:16px/1.5 Arial;color:#163344"><h2>Stock &amp; ETF watchlist</h2>' +
    '<p>' + escape(title) + '</p><p>' + note + '</p>';
  for (const kind of ["etf", "stock"]) {
    const group = rows.filter(r => r.kind === kind);
    if (!group.length) continue;
    const label = kind === "etf" ? "ETFs" : "Stocks";
    lines.push("", label);
    html += '<h3>' + label + '</h3><table width="100%" cellpadding="7" cellspacing="0">' +
      '<tr style="background:#163344;color:white;text-align:left"><th>Symbol</th><th>Signal</th><th>Price</th><th>Buy</th><th>Sell</th></tr>';
    for (const r of group) {
      const values = [r.symbol, r.stance, r.price, r.buyAt, r.sellAt];
      html += '<tr style="background:#e7f5f1">' + values.map(v => '<td>' + escape(v) + '</td>').join("") +
        '</tr><tr><td colspan="5">' + escape(r.chart) + '<br>' + escape(r.news) + '</td></tr>';
      lines.push(r.symbol + " · " + r.stance + " | Buy " + r.buyAt + " · Sell " + r.sellAt);
    }
    html += "</table>";
  }
  if (missing) lines.push(missing);
  return { html: html + '<p>' + escape(missing) + '</p></div>', telegram: lines.join("\n") };
}

export async function sendTelegram(token, chat, text, request = fetch) {
  if (!/^[0-9]+:[\w-]+$/.test(token)) throw new Error("Invalid Telegram token");
  const chars = Array.from(text);
  while (chars.length) {
    const part = chars.splice(0, 2000).join("");
    const response = await request("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: part }),
    });
    if (!response.ok || !(await response.json()).ok) throw new Error("Telegram rejected message");
  }
}
