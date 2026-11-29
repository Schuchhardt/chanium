import { z } from "zod";
import { budgetOptions, quoteSegments, urgencyOptions, usStates, sourceOptions } from "@/content/quote";

const ids = <T extends { id: string }>(opts: T[]) => opts.map((o) => o.id) as [string, ...string[]];

const count = z.coerce.number().int().min(0).max(1_000_000);

export const MAX_CHAT_MESSAGES = 40;

/** One turn of the /quote chat, as the browser sends it to /api/quote. */
export const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(2000),
      }),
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
