"use client";

import Link from "next/link";
import Script from "next/script";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { quoteCopy, quoteSegments } from "@/content/quote";
import { MAX_CHAT_MESSAGES, MAX_MESSAGE_CHARS, looksLikeEmail, needsEmail } from "@/lib/quote/schema";
import { track } from "@/lib/analytics";
import { readUtmCookie } from "@/lib/utm";
import { ToolIcon, cx } from "../ui";

const STORAGE_KEY = "ch_quote_chat_v1";
/** Cloudflare Turnstile; the bot check is skipped entirely when this isn't set (local dev). */
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

interface Turnstile {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface Saved {
  messages: Message[];
  quickReplies: string[];
  quoteId?: string;
  /** Signed proof from the server that this browser passed Turnstile; skips the check on later turns. */
  pass?: string;
}

const fresh: Saved = { messages: [], quickReplies: quoteCopy.starters };

function load(): Saved {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...fresh, ...JSON.parse(raw) };
  } catch {
    // Storage unavailable (private mode) — start fresh.
  }
  return fresh;
}

/** Renders **bold** spans; everything else is plain text. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? (
          <strong key={i} className="font-semibold text-title">
            {p.slice(2, -2)}
          </strong>
        ) : (
          p
        ),
      )}
    </>
  );
}

function Bubble({ role, children }: { role: Message["role"]; children: ReactNode }) {
  const mine = role === "user";
  return (
    <li className={cx("fade-up flex gap-3", mine ? "justify-end" : "justify-start")}>
      {!mine && (
        <span aria-hidden="true" className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-solid font-display text-lg text-accent-fg italic">
          c
        </span>
      )}
      <div
        className={cx(
          "max-w-[85%] rounded-[18px] px-4 py-3 text-[1.05rem] leading-relaxed whitespace-pre-wrap sm:max-w-[75%]",
          mine ? "rounded-br-[6px] bg-accent-solid text-accent-fg" : "rounded-bl-[6px] border border-line bg-card text-fg",
        )}
      >
        <span className="sr-only">{mine ? "You: " : "Chanium: "}</span>
        {children}
      </div>
    </li>
  );
}

/** `packageNames` maps package slug → name; prices stay on the server. */
export function QuoteChat({ packageNames }: { packageNames: Record<string, string> }) {
  const params = useSearchParams();
  const [chat, setChat] = useState<Saved>(fresh);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [website, setWebsite] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const booted = useRef(false);
  const [token, setToken] = useState<string | null>(null);
  const widgetRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const deferred = useRef<{ text: string; base: Saved } | null>(null);
  const gate = needsEmail(chat.messages);
  const verifying = Boolean(TURNSTILE_SITE_KEY) && !chat.pass && !token;

  function renderWidget() {
    if (!window.turnstile || !widgetRef.current || widgetId.current) return;
    widgetId.current = window.turnstile.render(widgetRef.current, {
      sitekey: TURNSTILE_SITE_KEY,
      appearance: "interaction-only", // invisible unless Cloudflare needs the visitor to click
      callback: (t: string) => setToken(t),
      "expired-callback": () => setToken(null),
      "error-callback": () => setToken(null),
    });
  }

  function resetWidget() {
    setToken(null);
    if (window.turnstile && widgetId.current) window.turnstile.reset(widgetId.current);
  }

  // A message queued before the bot check finished (the "Ask for a price" opener) goes out now.
  useEffect(() => {
    if (token && deferred.current) {
      const { text, base } = deferred.current;
      deferred.current = null;
      void send(text, base);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Restore the conversation, and open with the package question when the visitor clicked
  // "Ask for a price" on a package card.
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    const saved = load();
    const pkg = packageNames[params.get("ask") ?? ""];
    setChat(saved);
    if (pkg && saved.messages.length === 0) void send(`How much does ${pkg} cost?`, saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(chat));
    } catch {}
  }, [chat]);

  useEffect(() => {
    const list = listRef.current;
    list?.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chat.messages.length, pending]);

  async function send(text: string, base: Saved = chat) {
    const content = text.trim();
    if (!content || pending) return;
    if (needsEmail(base.messages) && !looksLikeEmail(content)) {
      setError(quoteCopy.emailInvalid);
      return;
    }
    if (TURNSTILE_SITE_KEY && !base.pass && !token) {
      deferred.current = { text: content, base };
      return;
    }
    const messages = [...base.messages, { role: "user" as const, content }].slice(-MAX_CHAT_MESSAGES);
    if (base.messages.length === 0) {
      track("quote_started", { segment: params.get("segment"), employee: params.get("employee"), ask: params.get("ask") });
    }
    setChat({ ...base, messages, quickReplies: [] });
    setDraft("");
    setError(null);
    setPending(true);
    try {
      const segment = params.get("segment");
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages,
          quoteId: base.quoteId,
          segment: quoteSegments.some((s) => s.id === segment) ? segment : undefined,
          employee: params.get("employee") ?? undefined,
          ask: params.get("ask") ?? undefined,
          utm: readUtmCookie() ?? undefined,
          pass: base.pass,
          turnstile: base.pass ? undefined : (token ?? undefined),
          website,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        quick_replies?: string[];
        quoteId?: string;
        submitted?: boolean;
        error?: string;
        pass?: string;
        challenge?: boolean;
      };
      // Turnstile tokens are single-use: whatever happened, the next turn needs the pass or a new token.
      if (!base.pass) setToken(null);
      const pass = data.pass ?? base.pass;
      if (data.challenge) {
        base = { ...base, pass: undefined };
        resetWidget();
      } else if (pass !== base.pass) {
        base = { ...base, pass };
      }
      if (!res.ok || !data.reply) throw new Error(data.error || quoteCopy.error);
      if (data.submitted) track("quote_submitted", { segment: segment ?? null });
      setChat({
        messages: [...messages, { role: "assistant", content: data.reply }],
        quickReplies: data.quick_replies ?? [],
        quoteId: data.quoteId ?? base.quoteId,
        pass,
      });
    } catch (err) {
      // Keep the visitor's message so they can retry it with one tap.
      setError(err instanceof Error ? err.message : quoteCopy.error);
      setChat(base);
      setDraft(content);
    } finally {
      setPending(false);
      inputRef.current?.focus();
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(draft);
  };

  const restart = () => {
    setChat({ ...fresh, pass: chat.pass });
    setDraft("");
    setError(null);
  };

  return (
    <section className="hero-glow">
      <div className="mx-auto flex min-h-[calc(100dvh-88px)] max-w-3xl flex-col px-4 pt-10 pb-4 sm:px-6 sm:pt-16">
        <header className="flex items-start justify-between gap-6">
          <div>
            <h1 className="font-display text-4xl leading-[1.05] tracking-[-0.02em] text-title sm:text-6xl">{quoteCopy.title}</h1>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">{quoteCopy.intro}</p>
          </div>
          {chat.messages.length > 0 && (
            <button
              type="button"
              onClick={restart}
              className="link-draw mt-2 shrink-0 font-mono text-[0.72rem] font-semibold uppercase tracking-[0.1em] text-muted hover:text-title"
            >
              {quoteCopy.restart}
            </button>
          )}
        </header>

        <ol ref={listRef} role="log" aria-live="polite" aria-label="Conversation" className="mt-10 flex-1 space-y-4">
          <Bubble role="assistant">{quoteCopy.greeting}</Bubble>
          {chat.messages.map((m, i) => (
            <Bubble key={i} role={m.role}>
              {m.role === "assistant" ? <Rich text={m.content} /> : m.content}
            </Bubble>
          ))}
          {pending && (
            <li className="flex items-center gap-3" aria-label={quoteCopy.thinking}>
              <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-solid font-display text-lg text-accent-fg italic">
                c
              </span>
              <span className="typing flex gap-1 rounded-[18px] rounded-bl-[6px] border border-line bg-card px-4 py-4" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </li>
          )}
        </ol>

        <div className="sticky bottom-0 -mx-4 mt-6 bg-gradient-to-t from-bg via-bg to-bg/0 px-4 pt-6 pb-3 sm:-mx-6 sm:px-6">
          {!pending && !gate && chat.quickReplies.length > 0 && (
            <div role="group" aria-label="Suggested answers" className="mb-3 flex flex-wrap gap-2">
              {chat.quickReplies.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => void send(r)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-card px-4 text-[0.95rem] text-fg transition-colors hover:border-accent hover:bg-accent-tint hover:text-title"
                >
                  <ToolIcon name={r} size={18} />
                  {r}
                </button>
              ))}
            </div>
          )}
          {gate && !error && (
            <p className="mb-3 text-sm text-title">{quoteCopy.emailGate}</p>
          )}
          {error && (
            <p role="alert" className="mb-3 text-sm text-danger">
              {error}
            </p>
          )}
          <form onSubmit={onSubmit} className="flex items-end gap-2 rounded-[22px] border border-line-strong bg-card p-2 shadow-elevated focus-within:border-accent">
            <label htmlFor="quote-input" className="sr-only">
              {quoteCopy.placeholder}
            </label>
            <textarea
              id="quote-input"
              ref={inputRef}
              rows={1}
              value={draft}
              maxLength={MAX_MESSAGE_CHARS}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(draft);
                }
              }}
              placeholder={gate ? quoteCopy.emailPlaceholder : quoteCopy.placeholder}
              inputMode={gate ? "email" : undefined}
              className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-[1.05rem] text-title outline-none placeholder:text-subtle [field-sizing:content]"
            />
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="absolute -left-[9999px] h-px w-px opacity-0"
            />
            <button
              type="submit"
              disabled={pending || verifying || !draft.trim()}
              className="inline-flex min-h-11 items-center rounded-full bg-accent-solid px-5 font-mono text-[0.78rem] font-semibold uppercase tracking-[0.1em] text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-40"
            >
              {quoteCopy.send}
            </button>
          </form>
          {TURNSTILE_SITE_KEY && (
            <>
              <Script
                src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
                strategy="afterInteractive"
                onReady={renderWidget}
              />
              <div ref={widgetRef} className="mt-3 flex justify-center empty:hidden" />
              {verifying && <p className="mt-2 text-center text-xs text-subtle">{quoteCopy.verifying}</p>}
            </>
          )}
          <p className="mt-3 text-center text-xs leading-relaxed text-subtle">
            {chat.quoteId ? quoteCopy.submitted : quoteCopy.consent}{" "}
            <Link href="/privacy" className="underline underline-offset-2 hover:text-title">
              {quoteCopy.privacyLink}
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
