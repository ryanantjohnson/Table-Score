const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
const apply = readFileSync(__dirname + '/apply.sql', 'utf8');
const restore = readFileSync(__dirname + '/restore.sql', 'utf8');
const owner = '00000000-0000-0000-0000-000000000002';
const other = '00000000-0000-0000-0000-000000000003';
const restaurant = '00000000-0000-0000-0000-000000000004';

(async () => {
  const db = new PGlite();
  const query = async sql => (await db.query(sql)).rows;
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema private;
      create schema auth;
      grant usage on schema private,auth to anon,authenticated;
      create function auth.uid() returns uuid language sql stable
      as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
      create table public.restaurants(id uuid primary key,name text,latitude float8,longitude float8,google_place_id text);
      insert into public.restaurants values('${restaurant}','Synthetic food venue',30,-97,'synthetic-id');
      create table public.ratings(id uuid primary key default gen_random_uuid(),user_id uuid not null,
        restaurant_id uuid not null references public.restaurants, atmosphere numeric,cleanliness numeric,taste numeric,
        quality numeric,portions numeric,price numeric,service numeric,overall_score numeric generated always as (taste) stored,
        best_dish text,would_return text,quick_take text,verified_visit boolean,visit_latitude float8, visit_longitude float8,
        created_at timestamptz, rating_count_before integer,unique_raters_before integer,community_score_before numeric,
        discovery_snapshot_at timestamptz);
      create function public.get_account_contributor_status(p_user_ids uuid[])
      returns table(user_id uuid,qualifying_ratings bigint) language sql security definer set search_path='' as $$
        with targets as (select unnest(p_user_ids) id)
        select r.user_id,count(*) from public.ratings r join targets t on t.id=r.user_id
        where r.verified_visit and r.visit_latitude between -90 and 90
          and r.visit_longitude between -180 and 180 group by r.user_id
      $$;
      create table public.rating_comments(id int primary key,rating_id uuid references public.ratings(id));
      alter table public.ratings enable row level security;
      grant select on public.ratings,public.restaurants to anon,authenticated;
      grant insert,update,delete on public.ratings to authenticated;
      create policy ratings_read on public.ratings for select using(true);
      create policy private_account on public.ratings as restrictive for select
        using(user_id<>'${other}' or user_id=auth.uid());
      create policy own_write on public.ratings for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
      create view public.feed with (security_invoker=true) as
        select r.id, r.verified_visit, x.name from public.ratings r join public.restaurants x on x.id=r.restaurant_id;
      grant select on public.feed to anon,authenticated;
      create function public.tablescore_apply_verified_visit() returns trigger language plpgsql security definer as $$
      declare r public.restaurants%rowtype;
      begin
        select * into r from public.restaurants where id=new.restaurant_id;
        new.verified_visit:=coalesce(r.google_place_id is not null and
          6371008.8*2*asin(least(1,sqrt(
            power(sin(radians(r.latitude-new.visit_latitude)/2),2)+cos(radians(new.visit_latitude))*cos(radians(r.latitude))*
            power(sin(radians(r.longitude-new.visit_longitude)/2),2))))<=152.4,false);
        return new;
      end $$;
      create trigger tablescore_verified_visit_trigger before insert or update of restaurant_id,visit_latitude,visit_longitude,verified_visit
        on public.ratings for each row execute function public.tablescore_apply_verified_visit();
      insert into public.ratings(id,user_id,restaurant_id,visit_latitude,visit_longitude) values
        ('00000000-0000-0000-0000-000000000005','${owner}','${restaurant}',30,-97),
        ('00000000-0000-0000-0000-000000000006','${other}','${restaurant}',30,-97);
      insert into public.rating_comments values(1,'00000000-0000-0000-0000-000000000005');
    `);
    const snapshot = (await query('select * from public.ratings order by id'));
    await db.exec(apply);
    assert.deepEqual(await query('select * from private.ratings order by id'),snapshot);
    assert.equal((await query(`select qualifying_ratings::int n from public.get_account_contributor_status(array['${owner}'::uuid])`))[0].n,1);
    await db.exec('set role anon');
    let rows = await query('select * from public.ratings');
    assert.equal(rows.length,1);
    assert.equal(rows[0].visit_latitude,null);
    assert.equal(rows[0].visit_longitude,null);
    assert.equal((await query('select * from public.feed')).length,1);
    await assert.rejects(query('select visit_latitude from private.ratings'),/permission denied/);
    await assert.rejects(db.exec(`insert into public.ratings(user_id,restaurant_id) values('${owner}','${restaurant}')`),/permission denied/);
    await db.exec(`reset role; set app.uid='${owner}'; set role authenticated`);
    await assert.rejects(query('select visit_longitude from private.ratings'),/permission denied/);
    for (const [lat, expected] of [[30,true],[30.02,false],[null,false]]) {
      rows = await query(`insert into public.ratings(user_id,restaurant_id,visit_latitude,visit_longitude,taste)
        values('${owner}','${restaurant}',${lat === null ? 'null' : lat},-97,8) returning *`);
      assert.equal(rows[0].verified_visit,expected);
      assert.equal(rows[0].visit_latitude,null);
      assert.equal(rows[0].visit_longitude,null);
      const edited = await query(`update public.ratings set quick_take='edited' where id='${rows[0].id}' returning *`);
      assert.equal(edited[0].verified_visit,expected);
    }
    await db.exec('reset role');
    assert.equal((await query('select count(*)::int n from private.ratings where visit_latitude is not null'))[0].n,4);
    await db.exec(restore);
    assert.equal((await query('select count(*)::int n from public.ratings where visit_latitude is not null'))[0].n,4);
    assert.equal((await query('select count(*)::int n from public.rating_comments'))[0].n,1);
    console.log('PASS: intact table/coordinates, SELECT *, per-role privacy, public feed, near/far/no GPS, edits, rollback and foreign keys');
  } finally { await db.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
