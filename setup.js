import { copyFileSync, constants, chmodSync } from "node:fs";

for (const [template, dest] of [[".env.example", ".env"], ["data/watchlist.example.json", "data/stock_watchlist.json"]]) {
  try {
    copyFileSync(template, dest, constants.COPYFILE_EXCL);
    chmodSync(dest, 0o600);
    console.log("Created", dest);
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
    console.log("Kept existing", dest);
  }
}
