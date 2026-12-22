-- Service-only, short claim lease and durable duplicate suppression.
begin;
create table public.pro_webhook_receipts_v12(
 event_id text primary key check (length(event_id) between 1 and 160),
 attempt uuid not null,
 claimed_at timestamptz not null default now(),
 completed_at timestamptz
);
alter table public.pro_webhook_receipts_v12 enable row level security;
revoke all on public.pro_webhook_receipts_v12 from public,anon,authenticated;
grant select,insert,update,delete on public.pro_webhook_receipts_v12 to service_role;
create index pro_webhook_receipt_retention_idx on public.pro_webhook_receipts_v12(completed_at);
create function public.claim_pro_webhook_v12(p_event_id text,p_attempt uuid) returns text
language plpgsql security invoker set search_path=''
as $$
declare n integer;r public.pro_webhook_receipts_v12%rowtype;
begin
 if p_event_id is null or p_attempt is null or length(p_event_id) not between 1 and 160 then raise exception 'Invalid event';end if;
 insert into public.pro_webhook_receipts_v12(event_id,attempt) values(p_event_id,p_attempt)
 on conflict(event_id) do update set attempt=excluded.attempt,claimed_at=now()
 where public.pro_webhook_receipts_v12.completed_at is null and public.pro_webhook_receipts_v12.claimed_at<now()-interval '90 seconds';
 get diagnostics n=row_count;
 if n=1 then return 'claimed';end if;
 select * into r from public.pro_webhook_receipts_v12 where event_id=p_event_id;
 return case when r.completed_at is not null then 'duplicate' else 'busy' end;
end;
$$;
create function public.finish_pro_webhook_v12(p_event_id text,p_attempt uuid) returns boolean
language plpgsql security invoker set search_path=''
as $$
declare n integer;
begin
 update public.pro_webhook_receipts_v12 set completed_at=now()
 where event_id=p_event_id and attempt=p_attempt and completed_at is null;
 get diagnostics n=row_count;return n=1;
end;
$$;
-- Mark failed attempts immediately retryable without erasing the duplicate ledger.
create function public.retry_pro_webhook_v12(p_event_id text,p_attempt uuid) returns boolean
language plpgsql security invoker set search_path=''
as $$
declare n integer;
begin
 update public.pro_webhook_receipts_v12 set claimed_at=now()-interval '91 seconds'
 where event_id=p_event_id and attempt=p_attempt and completed_at is null;
 get diagnostics n=row_count;return n=1;
end;
$$;
-- Only the service may resolve trusted provider identifiers to actual, non-guest users.
create function public.resolve_pro_webhook_users_v12(p_ids uuid[]) returns uuid[]
language sql stable security definer set search_path=''
as $$
 select coalesce(array_agg(id order by id),'{}'::uuid[]) from auth.users
 where id=any(p_ids) and cardinality(p_ids)<=20 and not coalesce(is_anonymous,false);
$$;
revoke all on function public.claim_pro_webhook_v12(text,uuid),public.finish_pro_webhook_v12(text,uuid),public.retry_pro_webhook_v12(text,uuid),public.resolve_pro_webhook_users_v12(uuid[]) from public,anon,authenticated;
grant execute on function public.claim_pro_webhook_v12(text,uuid),public.finish_pro_webhook_v12(text,uuid),public.retry_pro_webhook_v12(text,uuid),public.resolve_pro_webhook_users_v12(uuid[]) to service_role;
commit;
