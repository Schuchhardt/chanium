-- Chanium: rate limits for the /quote chat, shared by every Netlify function instance.
-- The Supabase project is shared with other apps: everything here is prefixed chanium_.
-- Apply by pasting into the SQL editor (see the note in 20261128000000_chanium_quotes_waitlist.sql).
-- Only creates chanium_* objects; never drops or alters anything else.

create table if not exists public.chanium_rate_hits (
  key text not null,                                    -- limiter name + hashed client key, never a raw IP
  hit_at timestamptz not null default now()
);

create index if not exists chanium_rate_hits_key_hit_at_idx on public.chanium_rate_hits (key, hit_at desc);

-- Only the service role (server) touches this table; no public policies on purpose.
alter table public.chanium_rate_hits enable row level security;

-- Sliding window: true and records the hit when the key is under its limit, false otherwise.
-- Denied requests aren't recorded, so hammering past the limit doesn't extend the block.
create or replace function public.chanium_rate_hit(p_key text, p_window_seconds integer, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  hits integer;
begin
  perform pg_advisory_xact_lock(hashtext('chanium_rate_hit:' || p_key));
  delete from public.chanium_rate_hits
    where key = p_key and hit_at < now() - make_interval(secs => p_window_seconds);
  select count(*) into hits from public.chanium_rate_hits where key = p_key;
  if hits >= p_limit then
    return false;
  end if;
  insert into public.chanium_rate_hits (key) values (p_key);
  return true;
end;
$$;

revoke all on function public.chanium_rate_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.chanium_rate_hit(text, integer, integer) to service_role;
