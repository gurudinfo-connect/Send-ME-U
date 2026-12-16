import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { logger } from './logger';

// Delivery order: Resend API -> Brevo API -> SMTP. The HTTPS APIs matter because many hosts (Render free, Railway, Fly) BLOCK outbound
// SMTP ports, so reset codes silently never left the server. Every failure is logged with the reason.
const transport = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000, // fail fast instead of hanging the request
    })
  : null;

const parseFrom = (from: string) => { const m = /^\s*(?:"?([^"<]*)"?\s*)?<([^>]+)>\s*$/.exec(from); return m ? { name: (m[1] || '').trim() || undefined, email: m[2].trim() } : { name: undefined, email: from.trim() }; };
const html = (text: string) => `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1b1d2a">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>').replace(/\b(\d{6})\b/, '<b style="font-size:24px;letter-spacing:4px">$1</b>')}</div>`;

async function viaResend(to: string, subject: string, text: string) {
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text, html: html(text) }), signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
async function viaBrevo(to: string, subject: string, text: string) {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ sender: parseFrom(env.MAIL_FROM), to: [{ email: to }], subject, textContent: text, htmlContent: html(text) }), signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

export const mailConfigured = () => !!(env.RESEND_API_KEY || env.BREVO_API_KEY || transport);

export async function sendMail(to: string, subject: string, text: string) {
  if (!mailConfigured()) { logger.warn({ to, subject }, 'email NOT SENT: no mail provider configured. Set RESEND_API_KEY, BREVO_API_KEY or SMTP_HOST'); return false; }
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      if (env.RESEND_API_KEY) await viaResend(to, subject, text);
      else if (env.BREVO_API_KEY) await viaBrevo(to, subject, text);
      else await transport!.sendMail({ from: env.MAIL_FROM, to, subject, text, html: html(text) });
      return true;
    } catch (e: any) {
      logger.error({ err: e.message, to, attempt }, 'email failed');
      if (attempt === 2) return false;
      await new Promise((r) => setTimeout(r, 800));
    }
  }
  return false;
}

/** Deliver a one-time code to an email address or phone number. */
export async function sendOtp(target: string, code: string, purpose: string) {
  const label = purpose === 'RESET_PASSWORD' ? 'password reset' : 'verification';
  const text = `Your Send ME/U ${label} code is ${code}. It expires in 10 minutes. If you did not request it, ignore this message.`;
  if (target.includes('@')) return sendMail(target, `Your Send ME/U ${label} code`, text);
  if (env.SMS_WEBHOOK_URL) { // plug in any SMS gateway that accepts a JSON webhook
    try { await fetch(env.SMS_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to: target, message: text }) }); return true; } catch (e: any) { logger.error({ err: e.message }, 'sms webhook failed'); }
  }
  logger.info({ target }, 'sms (no gateway configured, not sent)');
  return false;
}
