-- Emergency admission rollback. Existing guest-created pages, ratings, privacy
-- protections and pin expiration remain operational.
begin;
drop function public.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text);
alter function private.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text)
  set schema public;
grant execute on function public.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text)
to authenticated;
notify pgrst,'reload schema';
commit;
