-- First provision the public anon JWT and this project's android-push URL in Vault under
-- tablerec_android_push_gateway_anon and tablerec_android_push_endpoint respectively.
-- No private FCM credential belongs in this file. Server credentials are Edge Function secrets.

-- Scheduler signs a short-lived request using a Vault-only random key.
do $setup$
begin
 if not exists(select 1 from vault.secrets where name='tablerec_android_push_scheduler_key') then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'tablerec_android_push_scheduler_key');
 end if;
end; $setup$;
create or replace function public.tr_android_push_authorize_dispatch(p_time text,p_signature text)
returns boolean language plpgsql security definer set search_path='' as $fn$
declare secret text;
begin
 if p_time is null or p_time !~ '^[0-9]{10}$' or p_signature is null or p_signature !~ '^[0-9a-f]{64}$' then return false; end if;
 if abs(extract(epoch from clock_timestamp())-p_time::bigint)>90 then return false; end if;
 select decrypted_secret into secret from vault.decrypted_secrets where name='tablerec_android_push_scheduler_key';
 return coalesce(encode(extensions.hmac('android-push:dispatch:'||p_time,secret,'sha256'),'hex')=p_signature,false);
end; $fn$;
revoke all on function public.tr_android_push_authorize_dispatch(text,text) from public,anon,authenticated;
grant execute on function public.tr_android_push_authorize_dispatch(text,text) to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
-- The project's public anon JWT is stored in Vault at deployment time for gateway authentication.
-- No service-role API key is sent over pg_net.
create or replace function tr_android_push.request_dispatch(p_action text default 'dispatch')
returns bigint language plpgsql security definer set search_path='' as $fn$
declare ts text:=floor(extract(epoch from clock_timestamp()))::bigint::text; secret text; gateway text; endpoint text; signature text;
begin
 if p_action not in ('dispatch','diagnostics') then return null; end if;
 if p_action='dispatch' then
  if not exists(select 1 from tr_android_push.control where enabled) then return null; end if;
  if not exists(select 1 from tr_android_push.queue q join tr_android_push.devices d on d.installation_id=q.installation_id
    where q.status in ('pending','sending') and q.next_attempt<=now() and q.attempts<3
    and q.created_at>now()-interval '5 minutes' and d.active and d.binding_id=q.binding_id
    and tr_android_push.eligible(d.user_id,d.session_id)
    and case q.category when 'social' then d.social when 'engagement' then d.engagement else d.other end) then return null; end if;
 end if;
 select decrypted_secret into secret from vault.decrypted_secrets where name='tablerec_android_push_scheduler_key';
 select decrypted_secret into gateway from vault.decrypted_secrets where name='tablerec_android_push_gateway_anon';
 select decrypted_secret into endpoint from vault.decrypted_secrets where name='tablerec_android_push_endpoint';
 if secret is null or gateway is null or endpoint is null then return null; end if;
 signature:=encode(extensions.hmac('android-push:dispatch:'||ts,secret,'sha256'),'hex');
 return net.http_post(url:=endpoint,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||gateway,'apikey',gateway,'x-tr-push-time',ts,'x-tr-push-dispatch',signature),body:=jsonb_build_object('action',p_action),timeout_milliseconds:=55000);
end; $fn$;
revoke all on function tr_android_push.request_dispatch(text) from public,anon,authenticated;
-- The tick does not invoke the Edge Function when disabled or idle.
select cron.schedule('tablerec-android-push','* * * * *',$job$select tr_android_push.request_dispatch('dispatch');$job$);
