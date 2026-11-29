/**
 * Event layer for custom analytics. There is no provider wired up right now (the site runs on
 * Netlify, where Vercel Analytics doesn't work), so track() is a no-op. Every event still goes
 * through here so a provider can be plugged in at one place without touching the callers.
 */
export type EventName =
  | "quote_started"
  | "quote_submitted"
  | "quote_cta_clicked"
  | "waitlist_joined"
  | "playbook_cta_clicked";

type Props = Record<string, string | number | boolean | null>;

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function track(name: EventName, props?: Props) {}
