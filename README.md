# chanium.com

AI operations for real estate teams — fixed scope, fixed price, fixed date. Next.js 16 (App Router), Tailwind v4, deployed on Netlify.

## Getting started

```bash
pnpm install
cp .env.example .env.local   # every variable is optional for local dev
pnpm dev
```

| Script | What it does |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Next.js |
| `pnpm lint` / `pnpm typecheck` | ESLint / `tsc --noEmit` |
| `pnpm check:placeholders` | Lists bracketed launch values (`[N]`, `[X]`…) left in `/content`; exits 1 if any |

## Where things live

```
content/            All copy, as typed data. Edit here, never in components.
  site.ts           Nav, footer, guarantee, email
  home.ts           Home page
  segments.ts       /short-term-rentals, /property-management, /sales-teams, /luxury
  employees.ts      /ai-employees and /ai-employees/[slug]
  packages.ts       /packages and package cards everywhere
  cases.ts          /case-studies/[slug]
  quote.ts          Quote flow questions and options per segment
  playbooks/*.mdx   /playbooks/[slug] (frontmatter typed in content/types.ts)
app/                Routes (one metadata export each; OG image per route)
components/         Layout, UI primitives, section blocks, quote flow, MDX components
lib/quote/          Quote schema (Zod), Claude proposal, PDF, emails, pipeline
supabase/migrations SQL for the chanium_quotes and chanium_waitlist tables and the chanium_proposals bucket
```

Adding a segment, AI Employee, package, case study or playbook is a data change: add an entry (or an `.mdx` file) and the pages, sitemap and OG images pick it up.

## Quote pipeline

`/quote` is a chat (`components/quote/QuoteChat.tsx`). The site shows no prices; every "Ask for a price" button lands here (`?ask=<package>`, `?employee=`, `?segment=` seed the context). Each turn `POST /api/quote` sends the conversation to Claude (`lib/quote/chat.ts`, `claude-haiku-5-5` at low effort, structured output), which returns the reply, 2–6 quick-reply buttons and everything learned so far. Visitors can tap a suggestion or type freely. Claude answers price questions with the "from" prices in `content/packages.ts`.

Every turn passes these checks before Claude is called, so rejected traffic costs no tokens: 40 messages per IP per hour and 2,000 model calls per day site-wide (`lib/rate-limit.ts`, Supabase-backed), the honeypot, at most 1,000 characters per message, an email after 5 messages (`MAX_TURNS_WITHOUT_EMAIL`; the input then only accepts an email, and Claude is told to ask for it before the limit), and Cloudflare Turnstile once per conversation (`lib/quote/turnstile.ts`), after which the browser carries a signed one-hour pass.

When the visitor confirms, the route validates the lead, inserts it into Supabase `chanium_quotes` (with the transcript) and hands the quote id to the Netlify Background Function `netlify/functions/quote-pipeline-background.mts` (15-minute limit; regular functions are cut off far sooner). The function claims the row once through `pipeline_started_at`, so a retry or a stray call to its public URL never sends a second proposal. Under `next dev`, where that function doesn't exist, the same pipeline runs in `after()`. The pipeline:

1. Claude (`claude-opus-5-5`, structured output) writes the proposal and an internal build brief from the answers, the transcript and the packages/pricing in `content/`.
2. The proposal is rendered to PDF (`@react-pdf/renderer`) and uploaded to the private `chanium_proposals` bucket.
3. Resend emails the prospect the PDF, the Google Calendar booking link and the guarantee, from `QUOTE_FROM_EMAIL`, with replies going to `INTERNAL_NOTIFY_EMAIL`.
4. Resend emails `INTERNAL_NOTIFY_EMAIL` the internal brief, the proposal and the chat transcript, with a link to the row; Slack gets a summary if `SLACK_WEBHOOK_URL` is set.
5. If anything in the AI half fails, the prospect gets a "within 24 hours" email and the row is flagged `needs_attention`.

Preview the PDF layout locally at `/api/dev/proposal-pdf` (404 in production).

### Setup checklist

1. Run `supabase/migrations/20261128000000_chanium_quotes_waitlist.sql` in the Supabase SQL editor (not `supabase db push`: the project and its migration history are shared with other apps). Everything is prefixed: tables `chanium_quotes` and `chanium_waitlist`, bucket `chanium_proposals` (names live in `lib/supabase.ts`).
2. Verify the sending domain in Resend and set `QUOTE_FROM_EMAIL`.
3. Set every variable in `.env.example` in Netlify (Site configuration → Environment variables), for Production and Deploy Previews, with the Functions scope.
4. Run `supabase/migrations/20261129000000_chanium_rate_limits.sql` the same way. It backs the chat's rate limits; until it's applied they fall back to per-instance memory.
5. Create a Cloudflare Turnstile widget for chanium.com (and `*.netlify.app` for previews) and set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
6. Submit a real quote from a phone and confirm the PDF and internal brief arrive within 5 minutes.

## Design system

`app/globals.css` holds the tokens from the Chanium Real Estate Design System brief: light bone paper is primary (`--bg #F3EFE6`, `--ink #15201A`, `--accent #23513C` forest green, `--brass #A07A32` for highlights, `--deep` for dark panels), dark is the `prefers-color-scheme: dark` override. The Tailwind v4 `@theme` block maps them to semantic names (`bg`, `fg`, `title`, `muted`, `line`, `accent`, …) — Tailwind v4 has no `tailwind.config.ts`.

| Role | Font |
| --- | --- |
| Headlines, italic accents and body copy | Newsreader |
| Nav, buttons, labels, metrics, prices | IBM Plex Mono |

Motion lives in `components/motion.tsx` and the `/* motion */` block of `globals.css`: Lenis smooth scroll, word-by-word headline reveals (`SplitText`), fade/curtain reveals (`Reveal`), scroll parallax, count-up metrics, an integrations marquee and muted ambient films that only play on screen. Everything is off under `prefers-reduced-motion`.

## Media

Stills (GPT Image 2.5) and films (Seedance 2.5, image-to-video, re-encoded to H.264 ~1–2 MB) were generated with Higgsfield and are listed in `content/media.ts`. They load from the Higgsfield CDN by default (stills via `next/image`, allowed in `next.config.ts`). To self-host:

```bash
pnpm media:pull                 # downloads everything into public/media
NEXT_PUBLIC_MEDIA_LOCAL=1       # set in Netlify / .env.local
```
