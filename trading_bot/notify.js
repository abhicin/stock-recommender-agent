/**
 * Deliver a recommendation list by email (SMTP) or text (Twilio).
 * Either channel is enough. Both send when both are filled in.
 * The phone gets the same two sections with the chart note and headline removed
 * to shorten the message. Carrier segmentation may apply.
 */

import axios from "axios";
import nodemailer from "nodemailer";

export function notifyConfig(env = process.env) {
  return {
    emailTo: String(env.NOTIFY_EMAIL_TO || "").trim(),
    smtpHost: String(env.SMTP_HOST || "").trim(),
    smtpPort: Number(env.SMTP_PORT || 587),
    smtpUser: String(env.SMTP_USER || "").trim(),
    smtpPass: String(env.SMTP_PASS || ""),
    smtpSecure: ["1", "true", "yes"].includes(String(env.SMTP_SECURE || "").toLowerCase()),
    phoneTo: String(env.NOTIFY_PHONE_TO || "").trim(),
    twilioSid: String(env.TWILIO_ACCOUNT_SID || "").trim(),
    twilioToken: String(env.TWILIO_AUTH_TOKEN || ""),
    twilioFrom: String(env.TWILIO_FROM_NUMBER || "").trim(),
  };
}

export function emailReady(cfg) {
  return Boolean(cfg.emailTo && cfg.smtpHost && cfg.smtpUser && cfg.smtpPass);
}

export function smsReady(cfg) {
  return Boolean(cfg.phoneTo && cfg.twilioSid && cfg.twilioToken && cfg.twilioFrom);
}

/** Drop the long chart and news clauses. Keep ETF, Stocks, and each ticker line. */
export function compactReport(text) {
  return String(text || "")
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      if (trimmed.startsWith("Recommendations")) return true;
      if (trimmed === "ETF" || trimmed === "Stocks" || trimmed === "Could not price") return true;
      if (trimmed.startsWith("- ")) return true;
      return false;
    })
    .map((line) => {
      if (!line.startsWith("- ")) return line;
      const cut = line.split(". Chart:")[0];
      return cut.endsWith(".") ? cut : `${cut}.`;
    })
    .join("\n");
}

export async function sendEmail(cfg, text, html) {
  const transport = nodemailer.createTransport({
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    requireTLS: true,
    secure: cfg.smtpSecure || cfg.smtpPort === 465,
    auth: { user: cfg.smtpUser, pass: cfg.smtpHost.toLowerCase() === "smtp.gmail.com" ? cfg.smtpPass.replace(/\s/g, "") : cfg.smtpPass },
  });
  const subject = (text.split("\n")[0] || "Stock recommendations").slice(0, 120);
  await transport.sendMail({
    from: cfg.smtpUser,
    to: cfg.emailTo,
    subject,
    html,
    text,
  });
}

async function sendSms(cfg, text) {
  const body = compactReport(text).slice(0, 1500);
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.twilioSid)}/Messages.json`;
  await axios.post(
    url,
    new URLSearchParams({ To: cfg.phoneTo, From: cfg.twilioFrom, Body: body }),
    { auth: { username: cfg.twilioSid, password: cfg.twilioToken }, maxRedirects: 0, timeout: 20000 },
  );
}

export async function sendReport(text, env = process.env) {
  const cfg = notifyConfig(env);
  const sent = [];
  const problems = [];

  if (emailReady(cfg)) {
    try {
      await sendEmail(cfg, text);
      sent.push(`email ${cfg.emailTo}`);
    } catch (err) {
      problems.push(`email failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  } else if (cfg.emailTo || cfg.smtpHost || cfg.smtpUser) {
    problems.push("email needs NOTIFY_EMAIL_TO, SMTP_HOST, SMTP_USER, and SMTP_PASS");
  }

  if (smsReady(cfg)) {
    try {
      await sendSms(cfg, text);
      sent.push(`text ${cfg.phoneTo}`);
    } catch (err) {
      const detail = err?.response?.data?.message || (err instanceof Error ? err.message : String(err));
      problems.push(`text failed: ${detail}`);
    }
  } else if (cfg.phoneTo || cfg.twilioSid || cfg.twilioFrom) {
    problems.push("text needs NOTIFY_PHONE_TO, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER");
  }

  if (!sent.length && !problems.length) {
    return {
      sent,
      problems,
      summary: "Saved the list. No email or phone is configured.",
    };
  }
  const parts = [];
  if (sent.length) parts.push(`Sent ${sent.join(" and ")}.`);
  if (problems.length) parts.push(problems.join(" "));
  return { sent, problems, summary: parts.join(" ") };
}

// Only emit fixed messages. SMTP replies may contain addresses or credentials.
export function emailFailure(error) {
  if (error?.responseCode === 534) return "SMTP 534: check app password and account security.";
  if (error?.responseCode === 535) return "SMTP 535: login rejected. Check SMTP_USER and SMTP_PASS.";
  switch (error?.code) {
    case "EAUTH": return "SMTP login failed. Check SMTP_USER and SMTP_PASS.";
    case "EENVELOPE": return "Check sender and NOTIFY_EMAIL_TO addresses.";
    case "EDNS": case "ECONNECTION": case "ETIMEDOUT": case "ESOCKET":
      return "SMTP connection failed. Check host, port and network access.";
    case "ETLS": return "SMTP TLS negotiation failed. Check host and port.";
    case "EMESSAGE": return "SMTP server rejected the message.";
    default: return "SMTP delivery failed without a recognized error code.";
  }
}
