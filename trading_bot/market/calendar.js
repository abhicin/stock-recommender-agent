export function easternDate(now) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" }).format(now);
}

export async function sessionOpen(date, env = process.env, request = fetch) {
  const key = env.APCA_API_KEY_ID?.trim();
  const secret = env.APCA_API_SECRET_KEY?.trim();
  if (!key || !secret) throw new Error("Missing calendar credentials");
  const host = key.startsWith("PK") ? "paper-api.alpaca.markets" : "api.alpaca.markets";
  const response = await request("https://" + host + "/v2/calendar?start=" + date + "&end=" + date, {
    headers: { "APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret },
    redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Calendar unavailable");
  const sessions = await response.json();
  if (!Array.isArray(sessions)) throw new Error("Invalid calendar");
  return sessions.some(session => session.date === date);
}
