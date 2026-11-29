import { z } from "zod";
import { budgetOptions, quoteSegments, urgencyOptions, usStates, sourceOptions } from "@/content/quote";

const ids = <T extends { id: string }>(opts: T[]) => opts.map((o) => o.id) as [string, ...string[]];

const count = z.coerce.number().int().min(0).max(1_000_000);

export const MAX_CHAT_MESSAGES = 40;
/** Longest message the visitor can send; keeps a pasted wall of text from inflating every turn. */
export const MAX_MESSAGE_CHARS = 1000;
/** Messages a visitor can send before the chat asks for their email to continue. */
export const MAX_TURNS_WITHOUT_EMAIL = 5;

const EMAIL_RE = /[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}/i;

type ChatMessage = { role: "user" | "assistant"; content: string };

export const userTurns = (messages: ChatMessage[]) => messages.filter((m) => m.role === "user").length;
export const sharedEmail = (messages: ChatMessage[]) => messages.some((m) => m.role === "user" && EMAIL_RE.test(m.content));
export const looksLikeEmail = (text: string) => EMAIL_RE.test(text);

/** True once the visitor used their free messages without leaving an email. */
export const needsEmail = (messages: ChatMessage[]) =>
  userTurns(messages) >= MAX_TURNS_WITHOUT_EMAIL && !sharedEmail(messages);

/** One turn of the /quote chat, as the browser sends it to /api/quote. */
export const chatRequestSchema = z.object({
  messages: z
    .array(
      z
        .object({
          role: z.enum(["user", "assistant"]),
          // Assistant replies come back from the server, so only the visitor's side gets the tight cap.
          content: z.string().trim().min(1).max(2000),
        })
        .refine((m) => m.role === "assistant" || m.content.length <= MAX_MESSAGE_CHARS, "Message too long"),
    )
    .min(1)
    .max(MAX_CHAT_MESSAGES)
    .refine((m) => m[m.length - 1].role === "user", "The last message must be the visitor's"),
  /** Set once a proposal was requested in this conversation; the server never submits twice. */
  quoteId: z.uuid().optional(),
  segment: z.enum(ids(quoteSegments)).optional(),
  employee: z.string().max(60).optional(),
  /** Package slug when the visitor arrived from a "Ask for a price" button. */
  ask: z.string().max(60).optional(),
  utm: z.record(z.string(), z.string().max(300)).optional(),
  /** Cloudflare Turnstile token, sent until the server hands back a pass. */
  turnstile: z.string().max(4096).optional(),
  /** Signed pass from an earlier turn: proof this browser already passed Turnstile. */
  pass: z.string().max(200).optional(),
  /** Honeypot: real users never see or fill this. */
  website: z.string().max(0).optional(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

/** A quote ready for the proposal pipeline, assembled from the chat. */
export const quoteDataSchema = z.object({
  segment: z.enum(ids(quoteSegments)),
  stack: z.array(z.string().max(60)).max(30).default([]),
  stack_other: z.string().max(500).default(""),
  automations: z.array(z.string().max(120)).max(30).default([]),
  automations_other: z.string().max(1000).default(""),
  scale: z.object({
    units: count.optional(),
    leads_per_month: count.optional(),
    team_size: count.optional(),
  }),
  urgency: z.enum(ids(urgencyOptions)),
  budget_band: z.enum(ids(budgetOptions)),
  contact: z.object({
    name: z.string().trim().min(2).max(120),
    company: z.string().trim().min(1).max(160),
    email: z.email().max(200),
    phone: z.string().trim().max(40).default(""),
    state: z.union([z.enum(usStates as [string, ...string[]]), z.literal("")]).default(""),
    source: z.union([z.enum(sourceOptions as [string, ...string[]]), z.literal("")]).default(""),
  }),
  employee: z.string().max(60).optional(),
  utm: z.record(z.string(), z.string().max(300)).optional(),
  /** The chat that produced this quote, "Visitor:" / "Chanium:" lines. */
  transcript: z.string().max(100_000).default(""),
});

export type QuoteData = z.infer<typeof quoteDataSchema>;
