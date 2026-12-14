-- Disable guest admission without reviving obsolete Google metadata persistence.
-- Existing pages and server-managed coordinate expiry remain operational.
begin;
revoke execute on function public.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text)
from anon;
notify pgrst,'reload schema';
commit;
