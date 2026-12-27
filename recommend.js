/**
 * Print a two-section recommendation list for the watchlist.
 *
 *   node recommend.js
 *   node recommend.js --every 30
 *
 * --every repeats while this process is running. Closing the laptop lid
 * sleeps the machine and pauses Node, cron, and Jenkins alike. A scheduler
 * on this Mac only fires again after the Mac wakes.
 */

import dotenv from "dotenv";
import { buildRecommendations } from "./trading_bot/recommend.js";
import { sendReport } from "./trading_bot/notify.js";

dotenv.config();

function everyMinutes(argv) {
  const idx = argv.indexOf("--every");
  if (idx < 0) return 0;
  const n = Number(argv[idx + 1]);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error("--every needs a positive number of minutes");
  }
  return n;
}

async function once() {
  const text = await buildRecommendations();
  console.log(text);
  if (process.argv.includes("--preview")) return;
  const delivery = await sendReport(text);
  console.error(delivery.summary);
  if (delivery.problems.length) process.exitCode = 1;
}

const minutes = everyMinutes(process.argv.slice(2));
if (minutes > 0) {
  const tick = async () => {
    try {
      await once();
    } catch (err) {
      console.error(err instanceof Error ? err.message : err);
    }
  };
  await tick();
  setInterval(tick, minutes * 60 * 1000);
  console.error(
    `Repeating every ${minutes} min while this Mac stays awake. Sleep pauses the run.`,
  );
} else {
  await once().catch(err => { console.error(err.message); process.exitCode = 1; });
}
