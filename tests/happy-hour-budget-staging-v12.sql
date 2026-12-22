begin;
do $$ begin if not (select paused from public.happy_hour_provider_control_v12 where singleton) then raise exception 'Expected paused'; end if;end$$;
set local role service_role;
do $$ begin
if public.reserve_happy_staging_monthly_request() then raise exception 'Paused reservation allowed';end if;
update public.happy_hour_provider_control_v12 set paused=false where singleton;
for i in 1..150 loop if not public.reserve_happy_staging_monthly_request() then raise exception 'Premature cap at %',i;end if;end loop;
if public.reserve_happy_staging_monthly_request() then raise exception '151st request allowed';end if;
if (select sum(request_count) from public.happy_hour_provider_usage_v12)<>150 then raise exception 'Incorrect count';end if;
update public.happy_hour_provider_control_v12 set paused=true where singleton;
if public.reserve_happy_staging_monthly_request() then raise exception 'Pause failed';end if;
end $$;
set local role authenticated;
do $$ begin begin perform public.reserve_happy_staging_monthly_request();raise exception 'Client reservation allowed';exception when insufficient_privilege then null;end;end$$;
select 'PASS: paused, 150 accepted, 151 denied, client denied' as budget;
rollback;
