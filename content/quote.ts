import type { QuoteSegment } from "./types";

export interface Option {
  id: string;
  label: string;
}

export const quoteSegments: Option[] = [
  { id: "str", label: "Short-term rentals" },
  { id: "pm", label: "Property management" },
  { id: "sales", label: "Sales team" },
  { id: "luxury", label: "Luxury brokerage" },
  { id: "other", label: "Other" },
];

const crm = ["Follow Up Boss", "kvCORE", "BoomTown", "Lofty"];
const transaction = ["Dotloop", "SkySlope", "Brokermint"];

export const stackOptions: Record<QuoteSegment, string[]> = {
  sales: [...crm, ...transaction, "Google Workspace", "Other"],
  luxury: [...crm, "Salesforce", ...transaction, "Mailchimp", "Canva", "Google Workspace", "Other"],
  str: ["Guesty", "Hostaway", "Hospitable", "Airbnb", "Vrbo", "Breezeway", "PriceLabs", "QuickBooks", "Google Workspace", "Other"],
  pm: ["AppFolio", "Buildium", "Rent Manager", "Yardi", "Zillow Rental Manager", "QuickBooks", "Google Workspace", "Other"],
  other: ["Follow Up Boss", "Salesforce", "HubSpot", "AppFolio", "Guesty", "Dotloop", "Google Workspace", "Microsoft 365", "Other"],
};

export const automationOptions: Record<QuoteSegment, Option[]> = {
  sales: [
    { id: "lead-response", label: "Lead response" },
    { id: "lead-routing", label: "Lead routing" },
    { id: "transaction-tracking", label: "Transaction tracking" },
    { id: "document-checklists", label: "Document checklists" },
    { id: "agent-reporting", label: "Agent reporting" },
    { id: "commission-calc", label: "Commission calc" },
  ],
  luxury: [
    { id: "lead-response", label: "Lead response" },
    { id: "lead-routing", label: "Lead routing" },
    { id: "client-follow-up", label: "Client follow-up" },
    { id: "listing-marketing", label: "Listing marketing" },
    { id: "transaction-tracking", label: "Transaction tracking" },
    { id: "document-checklists", label: "Document checklists" },
  ],
  str: [
    { id: "guest-messaging", label: "Guest messaging" },
    { id: "check-in-logistics", label: "Check-in logistics" },
    { id: "cleaning-coordination", label: "Cleaning coordination" },
    { id: "owner-reports", label: "Owner reports" },
    { id: "review-responses", label: "Review responses" },
    { id: "maintenance-issues", label: "Maintenance issues" },
  ],
  pm: [
    { id: "maintenance-requests", label: "Maintenance requests" },
    { id: "vendor-dispatch", label: "Vendor dispatch" },
    { id: "leasing-follow-up", label: "Leasing follow-up" },
    { id: "showing-scheduling", label: "Showing scheduling" },
    { id: "tenant-comms", label: "Tenant comms" },
    { id: "owner-reports", label: "Owner reports" },
  ],
  other: [
    { id: "lead-response", label: "Lead response" },
    { id: "customer-messaging", label: "Customer messaging" },
    { id: "reporting", label: "Reporting" },
    { id: "document-workflows", label: "Document workflows" },
    { id: "data-sync", label: "Syncing data between tools" },
  ],
};

export const urgencyOptions: Option[] = [
  { id: "this-month", label: "This month" },
  { id: "next-quarter", label: "Next quarter" },
  { id: "exploring", label: "Just exploring" },
];

export const budgetOptions: Option[] = [
  { id: "lt-5k", label: "<$5k" },
  { id: "5-10k", label: "$5–10k" },
  { id: "10-20k", label: "$10–20k" },
  { id: "20k-plus", label: "$20k+" },
  { id: "unsure", label: "Not sure yet" },
];

export const sourceOptions = [
  "Google search",
  "A playbook",
  "LinkedIn",
  "Referral",
  "Podcast or event",
  "Other",
];

export const usStates = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL", "IN", "IA",
  "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM",
  "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA",
  "WV", "WI", "WY", "Outside the US",
];

/** Copy for the /quote chat. The assistant's own turns are written by Claude (lib/quote/chat.ts). */
export const quoteCopy = {
  seo: {
    title: "Get a price",
    description:
      "Ask our assistant what your AI operations would cost. A few questions, then a written, fixed-price proposal in your inbox within minutes.",
  },
  title: "Ask us anything about price.",
  intro: "Chat with our assistant. Pick an answer or type your own — it ends with a fixed-price proposal in your inbox.",
  greeting:
    "Hi! I'm Chanium's assistant. I can tell you what an AI build would cost for your team and put it in a written, fixed-price proposal. What kind of business do you run?",
  /** Quick replies under the greeting: the segments, plus a straight price question. */
  starters: [...quoteSegments.filter((s) => s.id !== "other").map((s) => s.label), "What does it cost?"],
  placeholder: "Type your answer…",
  send: "Send",
  thinking: "Typing…",
  restart: "Start over",
  consent: "By sharing your email you agree to receive your proposal and related follow-up from Chanium by email.",
  privacyLink: "Privacy policy",
  error: "Something went wrong on our side. Try again, or email hello@chanium.com.",
  rateLimited: "That's a lot of messages in a short time. Give it a minute, or email hello@chanium.com.",
  submitted: "Proposal requested — check your inbox in a few minutes.",
  /** Shown once the free messages are used without an email; the input then only takes an email. */
  emailGate: "To keep chatting, leave your email — it's also where your written price goes.",
  emailPlaceholder: "you@company.com",
  emailInvalid: "That doesn't look like an email address.",
  botCheck: "We couldn't verify you're human. Refresh the page and try again, or email hello@chanium.com.",
  verifying: "Verifying your browser…",
  busy: "We're getting a lot of requests right now. Email hello@chanium.com and we'll reply today.",
};
