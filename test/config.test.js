import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import dotenv from "dotenv";

test("public setup template contains only blank user settings and SMTP defaults", () => {
  const template = dotenv.parse(readFileSync(new URL("../.env.example", import.meta.url)));
  const defaults = { SMTP_PORT: "587", SMTP_SECURE: "false" };
  for (const name of ["APCA_API_KEY_ID", "APCA_API_SECRET_KEY", "SMTP_USER", "SMTP_PASS",
    "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "NOTIFY_EMAIL_TO", "NOTIFY_PHONE_TO"]) {
    assert.ok(template[name] === "", name + " must be present and blank");
  }
  for (const [name, value] of Object.entries(template)) {
    assert.ok(value === (defaults[name] ?? ""), name + " has a non-public default");
  }
});
