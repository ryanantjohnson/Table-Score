// Owner-only local calculator. Never sends cost data to an external service,
// sets Edge secrets, or activates purchases. Example values are not real costs.
import {readFile} from 'node:fs/promises';
import {estimateProEconomics,financialReviewGate} from '../supabase/functions/pro-status/financial-review.mjs';
const path=process.argv[2];
if(!path){console.error('Usage: node scripts/pro-financial-review.mjs /path/to/private-review.json');process.exitCode=2;}
else {
 try {
  const raw=await readFile(path,'utf8'),model=estimateProEconomics(JSON.parse(raw));
  if(!model)throw Error('Missing or invalid financial assumptions');
  console.log(JSON.stringify({estimate:model,review_gate_passes:financialReviewGate(raw),notice:'Forecast only. Review real invoices; no purchase activation performed.'},null,2));
 }catch(error){console.error('Review not accepted:',error.message);process.exitCode=2;}
}
