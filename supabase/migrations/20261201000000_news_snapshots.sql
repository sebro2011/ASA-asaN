-- Daily news snapshots for /api/news.
-- The scheduled refresh (GET /api/news/refresh, Vercel cron, CRON_SECRET) writes
-- one row per topic per run, so the feed survives serverless instance restarts
-- and provider outages. Only the server (service role) reads or writes this table.
-- Public news is already public; nothing here stores user data.
begin;

create table public.news_snapshots (
  id bigint generated always as identity primary key,
  topic text not null check (topic in ('all', 'missions', 'universe', 'earth')),
  fetched_at timestamptz not null default now(),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  sources jsonb not null check (jsonb_typeof(sources) = 'array')
);

create index news_snapshots_topic_fetched_idx
  on public.news_snapshots (topic, fetched_at desc);

-- Deny browser roles outright. The service role bypasses RLS and is the only writer.
alter table public.news_snapshots enable row level security;
revoke all on public.news_snapshots from anon, authenticated;

commit;
