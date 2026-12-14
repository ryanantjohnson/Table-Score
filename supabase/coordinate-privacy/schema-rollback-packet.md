# TableRec schema rollback packet

This downloadable copy contains only portable SQL and recovery instructions. Keep the actual production catalog export in an owner-controlled private location. Never include row data or credentials.

## Capture the live schema before approval

Run as the authorized database owner and save the result outside GitHub. Compare it with the previously captured private schema baseline before applying the hotfix.

```sql
select proname, pg_get_functiondef(oid) as definition, proacl::text as execute_acl
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('create_google_restaurant','tablescore_apply_verified_visit');

select tgname, pg_get_triggerdef(oid) as definition
from pg_trigger
where tgrelid = 'public.ratings'::regclass and not tgisinternal;

select tablename, policyname, permissive, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('ratings','rating_comments','rating_photos','rating_digs');

select pg_get_indexdef(indexrelid) as definition
from pg_index
where indrelid in ('public.restaurants'::regclass,'public.edge_response_cache'::regclass);
```

## Disable guest admission without removing data

Run only after the corrected guest-access migration. This keeps signed-in RPC access, existing restaurant associations, safety policies, and retention cleanup.

```sql
begin;
revoke execute on function public.create_google_restaurant(
  text,text,text,text,text,text,text,double precision,double precision,text,text,text
) from anon;
notify pgrst,'reload schema';
commit;
```

## Coordinate privacy recovery

If the privacy migration fails before commit, PostgreSQL rolls it back atomically. After a successful deployment, keep the original evidence in `private.rating_visit_coordinates` and keep the public transport fields null. Use a reviewed forward fix for the verifier. Restoring a former table dump or obsolete trigger that exposed precise coordinates is not a safe rollback. Confirm the existing Verified Visit threshold, guest/signed-in API reads, and private evidence count before and after an approved correction. This packet is a schema recovery aid, not a full database or Storage backup.
