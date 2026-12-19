-- Fixes PostgreSQL's one-character ESCAPE requirement in both NOVA search RPCs.
-- `!` is used as a dedicated LIKE escape marker; backslash is ordinary text.
-- This migration intentionally only replaces the functions and does not touch user data.

create or replace function public.nova_retrieve_knowledge(query text, match_limit integer default 5)
returns table (
  knowledge_file_id uuid,
  chunk_id uuid,
  title text,
  content text,
  rank real,
  chunk_index integer,
  created_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
declare
  raw text := trim(coalesce(query, ''));
  lim integer := least(greatest(coalesce(match_limit, 5), 1), 8);
  tsq tsquery;
  needle text;
begin
  if char_length(raw) < 2 then
    return;
  end if;

  tsq := websearch_to_tsquery('simple', raw);
  needle := '%' || replace(replace(replace(raw, '!', '!!'), '%', '!%'), '_', '!_') || '%';

  return query
    with ranked as (
      select
        c.knowledge_file_id,
        c.id as chunk_id,
        f.name as title,
        c.content,
        ts_rank(c.search_vector, tsq) as rank,
        c.chunk_index,
        f.created_at,
        row_number() over (
          partition by c.knowledge_file_id
          order by ts_rank(c.search_vector, tsq) desc, c.chunk_index
        ) as file_position
      from public.knowledge_chunks c
      join public.knowledge_files f on f.id = c.knowledge_file_id
      where tsq is not null and c.search_vector @@ tsq
    )
    select r.knowledge_file_id, r.chunk_id, r.title, r.content, r.rank, r.chunk_index, r.created_at
      from ranked r
     where r.file_position = 1
     order by r.rank desc, r.created_at desc
     limit lim;

  if found then
    return;
  end if;

  return query
    select distinct on (c.knowledge_file_id)
      c.knowledge_file_id,
      c.id,
      f.name,
      c.content,
      0::real,
      c.chunk_index,
      f.created_at
    from public.knowledge_chunks c
    join public.knowledge_files f on f.id = c.knowledge_file_id
    where c.content ilike needle escape '!' or f.name ilike needle escape '!'
    order by c.knowledge_file_id, c.chunk_index
    limit lim;
end;
$$;

revoke all on function public.nova_retrieve_knowledge(text, integer) from public, anon;
grant execute on function public.nova_retrieve_knowledge(text, integer) to authenticated;

create or replace function public.nova_search(query text, match_limit integer default 20)
returns table (
  kind text,
  id uuid,
  conversation_id uuid,
  title text,
  snippet text,
  rank real,
  created_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
declare
  raw text := trim(coalesce(query, ''));
  lim integer := least(greatest(coalesce(match_limit, 20), 1), 50);
  tsq tsquery;
  needle text;
begin
  if char_length(raw) < 2 then
    return;
  end if;

  tsq := websearch_to_tsquery('simple', raw);
  needle := '%' || replace(replace(replace(raw, '!', '!!'), '%', '!%'), '_', '!_') || '%';

  return query
    with knowledge_ranked as (
      select
        f.id,
        f.name,
        ts_headline(
          'simple', c.content, tsq,
          'StartSel=<mark>, StopSel=</mark>, MaxWords=28, MinWords=8, MaxFragments=1, FragmentDelimiter= … '
        ) as snippet,
        ts_rank(c.search_vector, tsq) as rank,
        f.created_at,
        row_number() over (partition by f.id order by ts_rank(c.search_vector, tsq) desc, c.chunk_index) as file_position
      from public.knowledge_chunks c
      join public.knowledge_files f on f.id = c.knowledge_file_id
      where tsq is not null and c.search_vector @@ tsq
    ),
    hits as (
      select
        'message'::text as kind,
        m.id,
        m.conversation_id,
        c.title,
        ts_headline('simple', left(m.content, 6000), tsq,
          'StartSel=<mark>, StopSel=</mark>, MaxWords=28, MinWords=8, MaxFragments=1, FragmentDelimiter= … ') as snippet,
        ts_rank(m.search_vector, tsq) as rank,
        m.created_at
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
      where tsq is not null and m.search_vector @@ tsq and not m.is_error and c.deleted_at is null

      union all

      select
        'document'::text,
        d.id,
        null::uuid,
        d.title,
        ts_headline('simple', left(d.content, 6000), tsq,
          'StartSel=<mark>, StopSel=</mark>, MaxWords=28, MinWords=8, MaxFragments=1, FragmentDelimiter= … '),
        ts_rank(d.search_vector, tsq),
        d.created_at
      from public.documents d
      where tsq is not null and d.search_vector @@ tsq and d.deleted_at is null

      union all

      select
        'conversation'::text,
        c.id,
        c.id,
        c.title,
        ''::text,
        ts_rank(c.search_vector, tsq),
        c.created_at
      from public.conversations c
      where tsq is not null and c.search_vector @@ tsq and c.deleted_at is null

      union all

      select
        'knowledge'::text,
        k.id,
        null::uuid,
        k.name,
        k.snippet,
        k.rank,
        k.created_at
      from knowledge_ranked k
      where k.file_position = 1
    )
    select h.kind, h.id, h.conversation_id, h.title, h.snippet, h.rank, h.created_at
      from hits h
     order by h.rank desc, h.created_at desc
     limit lim;

  if found then
    return;
  end if;

  return query
    with knowledge_fallback as (
      select distinct on (f.id)
        f.id,
        f.name,
        left(c.content, 240) as snippet,
        f.created_at
      from public.knowledge_files f
      join public.knowledge_chunks c on c.knowledge_file_id = f.id
      where f.name ilike needle escape '!' or c.content ilike needle escape '!'
      order by f.id, c.chunk_index
    ),
    fallback_hits as (
      select 'message'::text as kind, m.id, m.conversation_id, c.title,
             left(m.content, 240) as snippet, 0::real as rank, m.created_at
        from public.messages m
        join public.conversations c on c.id = m.conversation_id
       where m.content ilike needle escape '!' and not m.is_error and c.deleted_at is null
      union all
      select 'document'::text, d.id, null::uuid, d.title, left(d.content, 240), 0::real, d.created_at
        from public.documents d
       where (d.title ilike needle escape '!' or d.content ilike needle escape '!') and d.deleted_at is null
      union all
      select 'conversation'::text, c.id, c.id, c.title, ''::text, 0::real, c.created_at
        from public.conversations c
       where c.title ilike needle escape '!' and c.deleted_at is null
      union all
      select 'knowledge'::text, k.id, null::uuid, k.name, k.snippet, 0::real, k.created_at
        from knowledge_fallback k
    )
    select h.kind, h.id, h.conversation_id, h.title, h.snippet, h.rank, h.created_at
      from fallback_hits h
     order by h.created_at desc
     limit lim;
end;
$$;

revoke all on function public.nova_search(text, integer) from public, anon;
grant execute on function public.nova_search(text, integer) to authenticated;
