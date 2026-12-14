const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');

function load(path, context) {
  const input = fs.readFileSync(path, 'utf8')
    .replace(/^import .*;\s*$/gm, '')
    .replace(/^export /gm, '');
  vm.runInContext(stripTypeScriptTypes(input, { mode: 'strip' }), context, { filename: path });
}

async function check(endpoint, origin) {
  const calls = [];
  let responseBound;
  const context = vm.createContext({
    URL, Request, Response, TextEncoder, AbortSignal, AbortController, atob,
    crypto: globalThis.crypto, console, setTimeout, clearTimeout,
    Deno: { serve(handler) { responseBound = handler; }, env: { get: () => 'fixture' } },
    createClient() {
      return { async rpc(name, args) {
        calls.push([name, JSON.parse(JSON.stringify(args))]);
        return name === 'consume_edge_rate_limit'
          ? { data: [{ allowed: true, remaining: 10 }] } : { data: true };
      } };
    },
    async fetch(url) {
      assert.equal(new URL(url).hostname, 'places.googleapis.com');
      return Response.json({ places: [{
        id: 'synthetic-food-place', displayName: { text: 'Google-only label' },
        formattedAddress: 'Google-only address', primaryType: 'restaurant', types: ['restaurant'],
        location: { latitude: 30, longitude: -97 },
      }, {
        id: 'synthetic-museum', displayName: { text: 'Synthetic Museum' },
        primaryType: 'museum', types: ['museum'], location: { latitude: 30, longitude: -97 },
      }] });
    },
  });
  load('supabase/functions/_shared/restaurant-evidence.ts', context);
  if (endpoint === 'guest-restaurants') load('supabase/functions/_shared/guest-access.ts', context);
  load(`supabase/functions/${endpoint}/index.ts`, context);
  const headers = { origin, 'content-type': 'application/json', 'x-forwarded-for': '192.0.2.1' };
  if (endpoint === 'nearby-restaurants') {
    // Synthetic claims emulate an authenticated request after gateway validation.
    headers.authorization = `Bearer fixture.${Buffer.from('{"sub":"synthetic-auth-user"}').toString('base64url')}.fixture`;
  }
  const result = await responseBound(new Request('https://example.test', {
    method: 'POST', headers, body: JSON.stringify({ mode: 'search', query: 'synthetic fixture' }),
  }));
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('access-control-allow-origin'), origin);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  const payload = await result.json();
  assert.equal(payload.restaurants.length, 1);
  assert.equal(payload.restaurants[0].name, 'Google-only label');
  assert.deepEqual(calls.filter(([name]) => /cache|evidence/.test(name)), [[
    'record_google_food_place_evidence',
    { p_places: [{ place_id: 'synthetic-food-place', latitude: 30, longitude: -97 }] },
  ]]);
  assert.deepEqual(calls.find(([name]) => name === 'reserve_restaurant_google_search'),
    ['reserve_restaurant_google_search', { p_units: 1 }]);
  console.log(`PASS ${endpoint} ${origin}: provider-only display, bounded request and minimal cache evidence`);
}

(async () => {
  for (const endpoint of ['guest-restaurants', 'nearby-restaurants']) {
    for (const origin of ['capacitor://localhost', 'https://localhost']) await check(endpoint, origin);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
