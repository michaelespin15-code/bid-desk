alter table run add column dropped jsonb not null default '[]';

-- LangGraph checkpoints hold company data and have no company column, so only the worker's login gets in
create schema agent;
revoke all on schema agent from public;
grant usage on schema agent to bid_agent;

-- the worker's sweep looks across companies; it gets ids and nothing else
create function agent.unfinished_runs(idle_seconds double precision)
  returns table (id uuid, company_id uuid)
  language sql security definer set search_path = pg_catalog, pg_temp
  as $$ select id, company_id from public.run
        where status in ('queued', 'running') and updated_at <= now() - make_interval(secs => idle_seconds) $$;
revoke all on function agent.unfinished_runs(double precision) from public;
grant execute on function agent.unfinished_runs(double precision) to bid_agent;
