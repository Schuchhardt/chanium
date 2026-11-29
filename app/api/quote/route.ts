import { after, NextResponse } from "next/server";
import { quoteCopy } from "@/content/quote";
import { runChatTurn, type ChatTurn } from "@/lib/quote/chat";
import { chatRequestSchema, needsEmail, quoteDataSchema, sharedEmail, type ChatRequest } from "@/lib/quote/schema";
import { checkPass, issuePass, turnstileEnabled, verifyTurnstile } from "@/lib/quote/turnstile";
import { insertQuote, runQuotePipelineById, startBackgroundPipeline } from "@/lib/quote/pipeline";
import { clientIp, rateLimiter } from "@/lib/rate-limit";

// A full conversation is ~15 turns; this leaves room for questions without inviting abuse.
const limit = rateLimiter("quote-chat", 40, 60 * 60);
// Site-wide ceiling on model calls per day: a backstop if bots rotate IPs past everything else.
const dailyBudget = rateLimiter("quote-chat-daily", 2000, 24 * 60 * 60);

const FIELD_NAMES: Record<string, string> = {
  segment: "what kind of business you run",
  automations: "what you want to automate",
  name: "your name",
  company: "your company",
  email: "a valid email",
};

function transcript(req: ChatRequest, reply: string) {
  return [...req.messages, { role: "assistant", content: reply }]
    .map((m) => `${m.role === "user" ? "Visitor" : "Chanium"}: ${m.content}`)
    .join("\n");
}

/** Maps Claude's running lead to the pipeline's quote shape. */
function toQuote(req: ChatRequest, turn: ChatTurn) {
  const { lead } = turn;
  return quoteDataSchema.safeParse({
    segment: lead.segment ?? undefined,
    stack: lead.stack,
    automations: lead.automations,
    scale: {
      units: lead.units ?? undefined,
      leads_per_month: lead.leads_per_month ?? undefined,
      team_size: lead.team_size ?? undefined,
    },
    urgency: lead.urgency ?? "exploring",
    budget_band: lead.budget_band ?? "unsure",
    contact: {
      name: lead.name ?? "",
      company: lead.company ?? "",
      email: lead.email ?? "",
      phone: lead.phone ?? "",
      state: lead.state ?? "",
      source: lead.source ?? "",
    },
    employee: req.employee,
    utm: req.utm,
    transcript: transcript(req, turn.reply),
  });
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const { success } = await limit(ip);
  if (!success) return NextResponse.json({ error: quoteCopy.rateLimited }, { status: 429 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Honeypot filled → a polite canned reply so bots learn nothing.
  if (body && typeof body === "object" && "website" in body && (body as { website?: string }).website) {
    return NextResponse.json({ reply: "Thanks!", quick_replies: [] });
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const chat = parsed.data;

  // Every check below runs before the model is called, so a rejected turn costs no tokens.

  // Five messages without an email and the chat only accepts one that contains it.
  if (needsEmail(chat.messages.slice(0, -1)) && !sharedEmail(chat.messages)) {
    return NextResponse.json({ error: quoteCopy.emailGate, needsEmail: true }, { status: 403 });
  }

  // Bot check: one Turnstile challenge per conversation, then a signed pass for the rest of it.
  let pass: string | undefined;
  if (turnstileEnabled() && !checkPass(chat.pass)) {
    if (!(await verifyTurnstile(chat.turnstile, ip))) {
      return NextResponse.json({ error: quoteCopy.botCheck, challenge: true }, { status: 403 });
    }
    pass = issuePass();
  }

  if (!(await dailyBudget("all")).success) {
    console.error("[quote chat] daily model-call budget reached");
    return NextResponse.json({ error: quoteCopy.busy }, { status: 503 });
  }

  let turn: ChatTurn;
  try {
    turn = await runChatTurn(chat);
  } catch (err) {
    console.error("[quote chat]", err);
    return NextResponse.json({ error: quoteCopy.error, pass }, { status: 502 });
  }

  if (!turn.submit || chat.quoteId) {
    return NextResponse.json({ reply: turn.reply, quick_replies: turn.quick_replies, quoteId: chat.quoteId, pass });
  }

  const quote = toQuote(chat, turn);
  if (!quote.success) {
    // Claude thought it had everything; tell the visitor exactly what's still missing.
    const missing = Array.from(new Set(quote.error.issues.map((i) => String(i.path.at(-1) ?? i.path[0]))))
      .map((key) => FIELD_NAMES[key])
      .filter(Boolean);
    return NextResponse.json({
      reply: `Almost there — before I send your proposal I still need ${missing.join(", ") || "a couple of details"}.`,
      quick_replies: [],
      pass,
    });
  }

  const id = crypto.randomUUID();
  try {
    await insertQuote(id, quote.data);
  } catch (err) {
    console.error(`[quote ${id}]`, err);
    return NextResponse.json({ error: quoteCopy.error, pass }, { status: 500 });
  }

  // The proposal takes longer than a Netlify function may run, so a background function does it.
  if (!(await startBackgroundPipeline(new URL(req.url).origin, id))) {
    after(() => runQuotePipelineById(id, quote.data));
  }
  return NextResponse.json({ reply: turn.reply, quick_replies: turn.quick_replies, quoteId: id, submitted: true, pass });
}
