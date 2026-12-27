export function easternDate(now) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" }).format(now);
}

export async function calendar(start, date, env, request) {
  const key = env.APCA_API_KEY_ID?.trim();
  const secret = env.APCA_API_SECRET_KEY?.trim();
  if (!key || !secret) throw new Error("Missing calendar credentials");
  const host = key.startsWith("PK") ? "paper-api.alpaca.markets" : "api.alpaca.markets";
  const response = await request("https://" + host + "/v2/calendar?start=" + start + "&end=" + date, {
    headers: { "APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret },
    redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Calendar unavailable");
  const sessions = await response.json();
  if (!Array.isArray(sessions)) throw new Error("Invalid calendar");
  return sessions;
}

export async function previousSession(date, env = process.env, request = fetch) {
  const start = new Date(Date.parse(date) - 14 * 86400000).toISOString().slice(0,10);
  const sessions = await calendar(start, date, env, request);
  const prior = sessions.filter(s => s.date < date).at(-1);
  if (!prior) throw new Error("Missing prior trading day");
  return prior.date;
}

export async function sessionOpen(date, env = process.env, request = fetch) {
  const sessions = await calendar(date, date, env, request);
  return sessions.some(session => session.date === date);
}
