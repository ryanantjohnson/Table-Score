-- psql input. The local caller supplies an ASCII-armored RSA OpenPGP public key.
-- This read-only query returns encrypted data only.
begin read only;
select extensions.armor(extensions.pgp_pub_encrypt(
  jsonb_build_object(
    'captured_at',now(),
    'ratings',count(*),
    'verified',count(*) filter(where verified_visit is true),
    'evidence_rows',count(*) filter(where visit_latitude is not null or visit_longitude is not null),
    'rating_rows',coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb)
  )::text,
  extensions.dearmor(:'owner_public_key'),
  'cipher-algo=aes256,compress-algo=2'
)) from public.ratings r;
commit;
