import { assessment } from "./alignment.js";
import { safeLink } from "./retrieval.js";
import { groups, shortlist, watchlistKeys } from "./discovery.js";
import { riskPlan, price } from "./insights.js";
import { chartThreshold, formatReport } from "./recommend.js";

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

const guide="https://github.com/abhicin/stock-recommender-agent#indicator-glossary";
const style = label => {
  if (["GO LONG","bullish"].includes(label)) return ["🟢","#def5ec"];
  if (["GO SHORT","bearish"].includes(label)) return ["🔴","#ffeaea"];
  return ["🟡","#fff4d6"];
};
const signed = value=>Number.isFinite(value) ? (value>=0?"+":"−")+Math.abs(value).toFixed(2)+"%" : "—";
const money = value=>"$"+price(value).replace(/\.00$/,"");
const link = (url,label)=>'<a href="'+escape(url).replaceAll('"',"&quot;")+'">'+escape(label)+'</a>';
const titleCase = s=>s[0].toUpperCase()+s.slice(1);
const labels=["Entry","Target","Stop-loss","R:R"];

function levels(row) {
  const plan=riskPlan(row);
  if (!plan) {
    const text=row.stance==="WAIT" ? "Watch support "+money(row.support)+" · Resistance "+money(row.resistance) : "No valid risk plan";
    return {plain:text,rich:labeled(text),html:labeled(text)};
  }
  const values=[money(plan.entry),money(plan.target),money(plan.stop),"1:"+plan.reward.toFixed(2).replace(/\.00$/,"")];
  const format=list=>list.map((v,i)=>v.padEnd(Math.max(labels[i].length,values[i].length))).join("  ").trimEnd();
  const plain=format(labels)+"\n"+format(values);
  const html='<table width="100%" style="table-layout:fixed;text-align:center;border-collapse:collapse;margin:10px 0;background:white">'+
    '<tr>'+labels.map(s=>'<th style="padding-top:7px;font:bold 12px Arial;color:#486072">'+s+'</th>').join("")+'</tr>'+
    '<tr>'+values.map(s=>'<td style="padding:4px 0 8px;font:bold 14px Arial">'+s+'</td>').join("")+'</tr></table>';
  return {plain,html,rich:"<pre>"+escape(plain)+"</pre>"};
}

function references(sources) {
  const used=new Set();
  const links=[];
  for (const source of sources||[]) {
    const url=safeLink(source.url);
    if (!url || used.has(url) || links.length>=3) continue;
    used.add(url);
    const label=source.type+(source.date?" "+source.date:"");
    links.push({plain:label+" "+url,rich:link(url,label)});
  }
  return {plain:links.map(l=>l.plain).join(" · "),rich:links.map(l=>l.rich).join(" · ")};
}

// Escape user and provider text before applying the limited markup Telegram accepts.
function labeled(text) {
  return escape(text).replace(/(^| · | vs )(RSI\(14\)|RSI|Reason:|MACD|signal|SMA20|SMA50|Volume|Last|News|Chart score|Long threshold|Short threshold|Thresholds|AI(?: \((?:bullish|bearish|neutral|mixed)\))?:|Alignment:|Review:|Technical risk:|Risk:|R:R|Watch support|Resistance)(?= |\u00a0|$)/g,
    "$1<b>$2</b>");
}

function chartLabel(row) {
  const threshold=chartThreshold*100;
  const magnitude=Math.abs(row.chartScore)*100;
  const points=Math.round(magnitude);
  // A neutral reading just shy of the cutoff must not appear to qualify after rounding.
  const borderline=magnitude<threshold && points===threshold;
  const sign=points===0 ? "" : row.chartScore<0 ? "−" : "+";
  const cutoff=row.chartScore>=chartThreshold ? "Long threshold +"+threshold :
    row.chartScore<=-chartThreshold ? "Short threshold −"+threshold : "Thresholds ±"+threshold;
  const shown=borderline ? (row.chartScore<0 ? ">−" : "<+")+threshold : sign+points;
  return "Chart score "+shown+" · "+cutoff;
}

export function render({rows,skipped,text,discovery,ai,assessmentPolicy},rich=false) {
  const title=text.split("\n")[0].replace(/(\d{4}-\d\d-\d\d)T(\d\d:\d\d):[\d.]+Z/,"$1 $2 UTC");
  let html='<div style="max-width:640px;margin:auto;color:#163344;font:15px/1.45 Arial,sans-serif"><p style="color:#526879">'+escape(title)+'</p>';
  const blocks=[rich ? escape(title) : title];
  const add=(plain,formatted)=>blocks.push(rich ? formatted : plain);
  const heading=(label,level=2)=>{
    const css=level===2 ? "background:#163344;color:white;padding:9px 12px;font-size:18px" :
      level===3 ? "border-bottom:2px solid #a7c5c9;padding-bottom:5px;font-size:16px" :
      "font-size:14px;color:#116765";
    html+='<h'+level+' style="'+css+';margin:16px 0 6px">'+escape(label)+'</h'+level+'>';
    add(label,(level===2?"━━ ":level===4?"• ":"")+"<b>"+escape(label)+"</b>");
  };
  function byAsset(items,level,show) {
    const assets=Object.groupBy(items,r=>r.kind || (/ETF|ETP/.test(r.type) ? "etf" : "stock"));
    for (const [kind,label] of [["etf","ETFs"],["stock","Stocks"]]) {
      const list=assets[kind];
      if (!list?.length) continue;
      heading(label+" ("+list.length+")",level);
      show(list);
    }
  }
  const paragraph=s=>{html+='<p style="margin:4px 0">'+escape(s)+'</p>';add(s,escape(s));};
  if (ai?.mood) {
    const [marker,color]=style(ai.market);
    const header="Market sentiment — "+marker+" "+titleCase(ai.market);
    const changes=ai.proxies.map(p=>p.symbol+" "+signed(p.dayPct)).join(" · ");
    const reason="AI: "+ai.mood.reason;
    html+='<div style="background:'+color+';padding:14px;border-radius:8px"><b style="font-size:18px">'+
      escape(header)+'</b><br>'+escape(changes)+'<br>'+labeled(reason)+'</div>';
    add([header,changes,reason].join("\n"),"<b>"+escape(header)+"</b>\n"+escape(changes)+"\n"+labeled(reason));
  } else if (ai?.marketEnabled) paragraph("Market sentiment unavailable.");
  else if (ai && !ai.provider) paragraph(ai.message);

  if (ai?.coverage) paragraph(ai.coverage);
  function card(r) {
    const {label,plan:technical,warnings}=assessment(r,rows.includes(r),assessmentPolicy);
    const fallback = technical
      ? (100*Math.abs(technical.entry-technical.stop)/technical.entry).toFixed(1)+"% from entry to stop"
      : "No valid stop level";
    const [marker,color]=style(r.stance);
    const category=r.group && !["Bullish stocks","Bearish stocks","ETFs"].includes(r.group) ? " · "+r.group : "";
    const header=r.symbol+" — "+r.stance+category;
    const plan=levels(r);
    const meta=["Last "+money(r.price),r.context?.unusual?"Unusual volume":null,
      "News "+r.tone].filter(Boolean).join(" · ");
    const details=[
      ai && "Alignment: "+(label==="Conflicting" ? "⚠️ " : "")+label,
      warnings.length && "Review: "+warnings.join(" · "),
      chartLabel(r),r.indicators,r.conflict?"News conflicts with chart":null,
      r.ai ? "AI ("+r.ai.sentiment+"): "+r.ai.reason : r.chart?.replace(/ \(net [^)]+\)$/,""),
      r.ai?.risk ? "Risk: "+r.ai.risk :
        ai?.riskEnabled && r.stance!=="WAIT" && "Technical risk: "+fallback].filter(Boolean);
    const refs=references(ai?.rag ? r.ai?.sources : [{type:"News",url:r.stories?.[0]?.url}]);
    html+='<div style="margin:10px 0;padding:12px;border-radius:8px;background:'+color+'"><b>'+marker+' '+
      escape(header)+'</b><br><small>'+labeled(meta)+'</small><br>'+plan.html+
      '<div style="margin-top:5px;font-size:13px">'+details.map(labeled).join("<br>")+'</div>'+
      (refs.rich?'<div style="margin-top:6px">'+refs.rich+'</div>':'')+'</div>';
    add([marker+" "+header,meta,plan.plain,...details,refs.plain].filter(Boolean).join("\n"),
      ["<b>"+marker+" "+escape(header)+"</b>",labeled(meta),plan.rich,...details.map(labeled),refs.rich].filter(Boolean).join("\n"));
  }
  if (rows.length || skipped.length || !discovery) heading("My watchlist");
  byAsset(rows,3,list=>list.forEach(card));
  if (skipped.length) paragraph("Unavailable: "+skipped.join(", "));
  if (discovery) {
    const seen=watchlistKeys({rows,skipped});
    const selected=shortlist(discovery.rows,discovery.cfg?.strong,seen);
    const potential=shortlist(discovery.watch||[],discovery.cfg?.potential,seen);
    heading("Market discovery");
    const counts=selected.length+" strong · "+potential.length+" potential";
    paragraph(discovery.summary.replace(/\d+ (?:selections?\b|strong · \d+ potential)/,counts));
    heading("Strong Opportunities ("+selected.length+")",3);
    byAsset(selected,4,list=>list.forEach(card));
    heading("Potential Opportunities ("+potential.length+")",3);
    if (potential.length) paragraph("Monitor only · volume vs 20-day average");
    byAsset(potential,4,list=>{
      for (const r of list) {
        const [marker,color]=style(r.direction.toLowerCase());
        const tag=r.emerging?"Near confirmation":r.unusual?"Unusual volume":
          r.breakout?"Breakout watch":"Awaiting confirmation";
        const label=r.symbol+" — "+tag;
        const detail=[money(r.price),signed(r.change),r.type==="Leveraged/inverse ETP"?r.type:null,"Volume "+r.relative.toFixed(2)+"×",
          Number.isFinite(r.technical?.rsi14)?"RSI "+r.technical.rsi14.toFixed(1):null,
          Number.isFinite(r.reward)?"R:R\u00a01:"+r.reward.toFixed(2):null].filter(Boolean).join(" · ");
        const why="Reason: "+r.reason;
        const ref=references([{url:r.newsUrl,type:"News"}]);
        const header="<b>"+marker+" "+escape(label)+"</b>";
        const extra=ref.rich?" · "+ref.rich:"";
        html+='<div style="margin:6px 0;padding:10px;background:'+color+'">'+header+
          '<br>'+labeled(detail)+'<br>'+labeled(why)+extra+'</div>';
        add([marker+" "+label,detail,why,ref.plain].filter(Boolean).join("\n"),
          [header,labeled(detail),labeled(why)+extra].join("\n"));
      }
    });
  }
  const footer="Long = bullish · Short = bearish · WAIT = monitor. Chart points measure direction and magnitude, not win probability. Short losses can be unlimited.";
  const note=ai?.provider ? "AI · "+ai.provider+" / "+ai.model+(ai.rag?" · "+ai.evidenceCount+" retrieved sources":"") : "";
  html+='<p style="font-size:12px;color:#526879">'+escape(footer)+' '+link(guide,"Signal guide")+'<br>'+escape(note)+'</p></div>';
  add([footer,"Signal guide "+guide,note].filter(Boolean).join("\n"),escape(footer)+" "+link(guide,"Signal guide")+(note?"\n"+escape(note):""));
  return {html,telegram:rich?blocks:blocks.join("\n\n")};
}

function pack(blocks) {
  const parts=[];
  let part="";
  for (const block of blocks) {
    if (part && part.length+block.length+2>3900) {parts.push(part);part="";}
    part+=(part?"\n\n":"")+block;
  }
  if (part) parts.push(part);
  return parts;
}
export async function sendTelegram(token,chat,text,request=fetch) {
  if (!/^[0-9]+:[\w-]+$/.test(token)) throw new Error("Invalid Telegram token");
  const rich=Array.isArray(text);
  const parts=rich ? pack(text) : [];
  if (!rich) {
    const chars=Array.from(text);
    while (chars.length) parts.push(chars.splice(0,2000).join(""));
  }
  for (const [i,part] of parts.entries()) {
    if (i) await new Promise(resolve=>setTimeout(resolve,1100));
    const response=await request("https://api.telegram.org/bot"+token+"/sendMessage",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(20000),
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({chat_id:chat,text:part,link_preview_options:{is_disabled:true},
        ...(rich && {parse_mode:"HTML"})})
    });
    if (!response.ok || !(await response.json()).ok) throw Error("Telegram rejected message");
  }
}
