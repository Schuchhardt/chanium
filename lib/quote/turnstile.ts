import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../env";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const PASS_TTL_MS = 60 * 60 * 1000;

/**
 * Turnstile runs only when both keys are set, so local dev and previews without them still work,
 * and a half-configured deploy (secret but no widget on the page) can't lock everyone out.
 */
export const turnstileEnabled = () => Boolean(env.turnstileSecret && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

/** Checks a widget token with Cloudflare. Tokens are single-use, so this runs once per conversation. */
export async function verifyTurnstile(token: string | undefined, ip: string) {
  if (!env.turnstileSecret || !token) return false;
  try {
    const res = await fetch(VERIFY_URL, {
      method: "POST",
      body: new URLSearchParams({ secret: env.turnstileSecret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (err) {
    console.error("[turnstile] verify failed", err);
    return false;
  }
}

const sign = (exp: string) => createHmac("sha256", `chanium-pass:${env.turnstileSecret}`).update(exp).digest("base64url");

/**
 * After one successful Turnstile check the browser gets a signed, expiring pass, so the visitor
 * isn't challenged again on every message. Not tied to the IP: phones change networks mid-chat.
 */
export function issuePass() {
  const exp = String(Date.now() + PASS_TTL_MS);
  return `${exp}.${sign(exp)}`;
}

export function checkPass(pass: string | undefined) {
  if (!env.turnstileSecret || !pass) return false;
  const [exp, mac] = pass.split(".");
  if (!exp || !mac || Number(exp) < Date.now()) return false;
  const expected = Buffer.from(sign(exp));
  const given = Buffer.from(mac);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
