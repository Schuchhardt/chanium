-- Chanium: quote chat + AI Employee waitlist.
-- The Supabase project is shared with other apps, so every table, index and bucket is prefixed chanium_.
-- Apply by pasting into the SQL editor (or psql). Avoid `supabase db push` from this repo: the
-- migration history is shared too, and this repo doesn't hold the other apps' migrations.
-- Only creates chanium_* objects; never drops or alters anything else. gen_random_uuid() is
-- built into Postgres 13+, so no extension is needed.

create table if not exists public.chanium_quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  segment text not null check (segment in ('str', 'pm', 'sales', 'luxury', 'other')),
  stack text[] not null default '{}',
  stack_other text not null default '',
  automations text[] not null default '{}',
  automations_other text not null default '',
  scale jsonb not null default '{}'::jsonb,            -- units, leads_per_month, team_size
  urgency text not null,
  budget_band text not null,
  contact jsonb not null,                               -- name, company, email, phone, state, source
  recommended_package text,
  proposal_md text,
  proposal_pdf_url text,                                -- storage path in bucket "chanium_proposals"
  internal_brief_md text,
  employee_slug text,
  status text not null default 'new'
    check (status in ('new', 'proposal_sent', 'call_booked', 'accepted', 'lost')),
  needs_attention boolean not null default false,
  pipeline_error text,
  pipeline_started_at timestamptz,                      -- set once by whoever runs the proposal pipeline
  utm jsonb not null default '{}'::jsonb,
  transcript text not null default ''                  -- the chat that produced the quote
);

create index if not exists chanium_quotes_created_at_idx on public.chanium_quotes (created_at desc);
create index if not exists chanium_quotes_status_idx on public.chanium_quotes (status);

create table if not exists public.chanium_waitlist (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null,
  employee_slug text not null,
  segment text,
  utm jsonb not null default '{}'::jsonb,
  unique (email, employee_slug)
);

create index if not exists chanium_waitlist_employee_idx on public.chanium_waitlist (employee_slug);

-- Only the service role (server) touches these tables; no public policies on purpose.
alter table public.chanium_quotes enable row level security;
alter table public.chanium_waitlist enable row level security;

-- Private bucket for proposal PDFs.
insert into storage.buckets (id, name, public)
values ('chanium_proposals', 'chanium_proposals', false)
on conflict (id) do nothing;
