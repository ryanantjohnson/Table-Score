const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');

(async () => {
  const db = new PGlite();
  const sql = statement => db.exec(statement);
  const migration = fs.readFileSync('supabase/migrations/20261213150000_verified_visit_pin_repair.sql','utf8');
  try {
    await sql(`
      create role anon; create role authenticated; create role service_role;
      create schema private; create schema auth; create schema extensions;
      grant usage on schema auth to authenticated;
      create schema vault; create schema cron;
      create function auth.uid() returns uuid language sql as $$
        select nullif(current_setting('app.uid',true),'')::uuid
      $$;
      create function auth.jwt() returns jsonb language sql as $$ select '{}'::jsonb $$;
      create table vault.decrypted_secrets(name text,decrypted_secret text);
      insert into vault.decrypted_secrets values ('tablerec_verified_visit_google_places_key','fixture-key');
      create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
      create type extensions.http_header as (field text,value text);
      create type extensions.http_request as (method text,uri text,headers extensions.http_header[],content_type text,content text);
      create type extensions.http_response as (status int,content text);
      create function extensions.http_header(text,text) returns extensions.http_header language sql as $$
        select row($1,$2)::extensions.http_header $$;
      create function extensions.http_set_curlopt(text,text) returns boolean language sql as $$select true$$;
      create function extensions.http_reset_curlopt() returns boolean language sql as $$select true$$;
      create function extensions.http(request extensions.http_request) returns extensions.http_response
      language plpgsql as $$
      declare place text:=regexp_replace(request.uri,'^.*/','');
      begin
        if place='missing' or place='fixture-16' then return row(404,'{}')::extensions.http_response; end if;
        return row(200,jsonb_build_object('id',case when place='mismatch' then 'different' else place end,
          'types',jsonb_build_array('restaurant'),'location',jsonb_build_object('latitude',30,'longitude',-97))::text)
          ::extensions.http_response;
      end $$;
      create table public.restaurants(
        id uuid primary key default gen_random_uuid(),name text not null, google_place_id text unique,address text,
        formatted_address text,city text,state_region text,postal_code text,latitude double precision,
        longitude double precision,google_primary_type text,google_primary_type_name text,
        google_maps_url text,place_linked_at timestamptz
      );
      alter table public.restaurants enable row level security;
      grant select,update on public.restaurants to authenticated;
      create policy restaurants_read on public.restaurants for select using(true);
      create table public.ratings(id uuid primary key default gen_random_uuid(),restaurant_id uuid references public.restaurants,
        user_id uuid not null,visit_latitude double precision,visit_longitude double precision,verified_visit boolean not null,
        taste numeric,overall_score numeric generated always as (taste) stored,created_at timestamptz not null default now(),quick_take text);
      alter table public.ratings enable row level security;
      grant select,insert,update on public.ratings to authenticated;
      create policy ratings_own on public.ratings for all to authenticated
        using (auth.uid()=user_id) with check(auth.uid()=user_id);
      create table public.rating_photos(rating_id uuid references public.ratings,uri text);
      create table public.rating_comments(rating_id uuid references public.ratings,body text);
      create function public.tablescore_apply_verified_visit() returns trigger language plpgsql as $$
        begin new.verified_visit:=false;return new;end $$;
      create trigger tablescore_verified_visit_trigger before insert or update of restaurant_id,visit_latitude,visit_longitude,verified_visit on public.ratings
      for each row execute function public.tablescore_apply_verified_visit();
      create function private.tr_interaction_guard() returns trigger language plpgsql as $$
        begin if auth.uid() is distinct from new.user_id then raise exception 'Sign in required';end if;return new;end $$;
      create function private.tr_text_guard() returns trigger language plpgsql as $$
        begin if new.quick_take='legacy moderated sample' then raise exception 'Content rejected';end if;return new;end $$;
      create trigger tr_safety_ratings before insert or update on public.ratings for each row execute function private.tr_interaction_guard();
      create trigger tr_text_ratings before insert or update on public.ratings for each row execute function private.tr_text_guard();
      alter table public.ratings disable trigger user;
      insert into public.restaurants(name,google_place_id) select 'Restaurant '||i,'fixture-'||i from generate_series(1,16) i;
      insert into public.ratings(restaurant_id,user_id,visit_latitude,visit_longitude,verified_visit,taste,quick_take)
      select id,'00000000-0000-0000-0000-000000000001',lat,-97,false,8,'legacy moderated sample'
      from public.restaurants cross join (values (30.0),(30.02),(null)) as v(lat) where google_place_id='fixture-1';
      insert into public.rating_photos select id,'photo' from public.ratings where visit_latitude=30;
      insert into public.rating_comments select id,'comment' from public.ratings where visit_latitude=30;
      alter table public.ratings enable trigger user;
    `);
    const preserved = async () => (await db.query(`
      select to_jsonb(r)-'verified_visit' payload,p.uri,c.body from public.ratings r
      left join public.rating_photos p on p.rating_id=r.id left join public.rating_comments c on c.rating_id=r.id
      where quick_take='legacy moderated sample' order by id
    `)).rows;
    const privacyPath=process.env.TABLEREC_COORDINATE_PRIVACY_SQL;
    if(!privacyPath)throw Error('Set TABLEREC_COORDINATE_PRIVACY_SQL to the reviewed independent privacy migration.');
    await sql(fs.readFileSync(privacyPath,'utf8'));
    const before = await preserved();
    const originalProof=(await db.query('select * from private.rating_visit_coordinates order by rating_id')).rows;
    await sql(migration.replace(/^create extension.*;$/gm,''));
    await sql('grant usage on schema auth to authenticated;');
    const backfill=fs.readFileSync('supabase/verified-visit/backfill.sql','utf8');
    await sql(backfill.split("select format('select private.verified_visit_backfill_one")[0].replace(/^\\set.*$/gm,''));
    const ids=(await db.query('select restaurant_id from private.verified_visit_backfill order by restaurant_id')).rows;
    for(const row of ids)await db.query('select private.verified_visit_backfill_one($1)',[row.restaurant_id]);
    const stats=(await db.query(`select result,count(*)::int rows,sum(cardinality(promoted))::int promoted
      from private.verified_visit_backfill group by result order by result`)).rows;
    assert.deepEqual(stats,[{result:'repaired',rows:15,promoted:1},{result:'unresolved',rows:1,promoted:0}]);
    assert.deepEqual(await preserved(),before);
    const statuses=await db.query('select verified_visit from public.ratings r join private.rating_visit_coordinates v on v.rating_id=r.id order by v.latitude nulls last');
    assert.deepEqual(statuses.rows.map(r=>r.verified_visit),[true,false,false]);
    assert.deepEqual((await db.query('select * from private.rating_visit_coordinates order by rating_id')).rows,originalProof);
    assert.equal((await db.query('select count(*)::int n from public.ratings where visit_latitude is not null or visit_longitude is not null')).rows[0].n,0);
    await sql(`set role authenticated;set app.uid='00000000-0000-0000-0000-000000000001';`);
    const run=await db.query(`select * from public.create_google_restaurant('New','new',null,null,null,null,null,40,100)`);
    const repeat=await db.query(`select * from public.create_google_restaurant('New','new')`);
    assert.equal(run.rows[0].id,repeat.rows[0].id);
    assert.deepEqual((await db.query("select latitude,longitude from public.restaurants where google_place_id='new'")).rows,[{latitude:30,longitude:-97}]);
    assert.equal((await db.query("update public.restaurants set latitude=40 where google_place_id='new' returning latitude")).rows.length,0);
    await assert.rejects(db.query("select private.verified_visit_refresh_pin($1)",[run.rows[0].id]),/permission denied/);
    await assert.rejects(db.query("select * from public.link_restaurant_google_place($1,'new')",[run.rows[0].id]),/permission denied/);
    for(const place of ['missing','mismatch']) {
      await db.query("select * from public.create_google_restaurant('Unavailable',$1,null,null,null,null,null,40,100)",[place]);
      assert.equal((await db.query("select latitude from public.restaurants where google_place_id=$1",[place])).rows[0].latitude,null);
    }
    for(const [place,lat,expected] of [['new',30,true],['new',30.02,false],['missing',30,false],['new',null,false]]) {
      const inserted=await db.query(`insert into public.ratings(restaurant_id,user_id,visit_latitude,visit_longitude,verified_visit)
        select id,auth.uid(),$2,-97,true from public.restaurants where google_place_id=$1 returning verified_visit`,[place,lat]);
      assert.equal(inserted.rows[0].verified_visit,expected);
    }
    await sql('reset role;');
    await db.query("select * from public.link_restaurant_google_place($1,'new')",[run.rows[0].id]);
    assert.equal((await db.query("select latitude from public.restaurants where google_place_id='new'")).rows[0].latitude,30);
    const radius=(await db.query(`select private.verified_visit_in_range(0,degrees(152.39/6371008.8),0,0) inside,
      private.verified_visit_in_range(0,degrees(152.41/6371008.8),0,0) outside`)).rows[0];
    assert.deepEqual(radius,{inside:true,outside:false});
    await sql("set app.uid='';");
    const rollback=fs.readFileSync('supabase/verified-visit/rollback-backfill.sql','utf8');
    await sql(rollback.replace(/^\\set.*$/gm,''));
    assert.deepEqual(await preserved(),before);
    assert.equal((await db.query('select count(*)::int n from public.ratings where verified_visit and quick_take is not null')).rows[0].n,0);
    await sql(`update private.verified_visit_pin_cache set expires_at=now()-interval '1 second';
      select private.verified_visit_expire_pins();`);
    assert.equal((await db.query("select latitude from public.restaurants where google_place_id='new'")).rows[0].latitude,null);
    console.log('PASS: migration, trusted pin lookup, legacy RPCs, permissions, exact IDs, 152.4 m boundary, selective history, retention and rollback');
  } finally {
    await db.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
