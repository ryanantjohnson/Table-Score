// Uses the existing repository PGlite dependency. No hosted database.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
test('subscription lease migration is isolated, revoked safely, and rejects client writes',async()=>{
 const db=new PGlite();const user='11111111-1111-1111-1111-111111111111';
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
   create table auth.users(id uuid primary key); insert into auth.users values ('${user}');
   create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
   grant usage on schema auth to authenticated,anon;
   create table public.pro_access_grants(user_id uuid primary key,source text,expires_at timestamptz);
   create table public.account_marks(user_id uuid,mark_type text,is_active boolean);
   create function public.has_tablerec_pro() returns boolean language sql stable as $$select false$$;`);
  await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/pro-subscription-sync-v12.sql'),'utf8'));
  await db.exec(`select set_config('request.jwt.claim.sub','${user}',false);`);
  const active=async()=> (await db.query('select public.has_tablerec_pro() as active')).rows[0].active;
  const sync=async(observed,expiry)=> (await db.query('select public.sync_pro_subscription_v12($1,$2,$3) as accepted',[user,observed,expiry])).rows[0].accepted;
  assert.equal(await active(),false);
  const now=Date.now(),older=new Date(now-5000).toISOString(),newer=new Date(now-1000).toISOString(),expiry=new Date(now+86400000).toISOString();
  await db.exec('set role authenticated');await assert.rejects(()=>sync(older,expiry),/permission denied/);await db.exec('reset role');
  await db.exec('set role service_role');assert.equal(await sync(older,expiry),true);await db.exec('reset role');
  assert.equal(await active(),true);
  assert.equal((await db.query('select access_until<=observed_at+interval \'6 hours\' as limited from public.pro_subscription_state')).rows[0].limited,true);
  assert.equal(await sync(newer,null),true);assert.equal(await active(),false);
  assert.equal(await sync(older,expiry),false);assert.equal(await active(),false);
  await db.query("insert into public.pro_access_grants values ($1,'tester',now()+interval '1 day')",[user]);
  assert.equal(await active(),true);
  await db.exec('delete from public.pro_access_grants');
  await db.query("insert into public.account_marks values ($1,'first_round',true)",[user]);assert.equal(await active(),true);
 }finally{await db.close();}
});
