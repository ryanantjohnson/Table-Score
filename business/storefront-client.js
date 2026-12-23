/* TableRec Business v1.2 — real staging RPC adapter, never fabricates success. */
(function(root){
'use strict';
const TYPES=['Announcement','Special','Happy hour','Event','Team spotlight'];
const ACCENTS=['#db641e','#295848','#934632','#314a70','#694a83'];
function adapter(client){
 if(typeof client?.rpc!=='function')throw Error('No authenticated backend.');
 async function rpc(name,params){const r=await client.rpc(name,params);if(r?.error)throw Error(r.error.code==='40001'?'Another device changed this. Refresh before trying again.':'Unable to complete this request. Check access and try again.');if(!r||r.data===undefined)throw Error('No server response.');return r.data;}
 return Object.freeze({
  owner:id=>rpc('tr_business_workspace_v12',{p_restaurant:id}),
  guest:id=>rpc('tr_business_guest_storefront_v12',{p_restaurant:id}),
  saveProfile:(id,p)=>rpc('tr_business_save_profile_v12',{p_restaurant:id,p_bio:p.bio,p_accent:p.accent,p_published:p.published,p_revision:p.revision}),
  savePost:(id,p)=>rpc('tr_business_save_post_v12',{p_restaurant:id,p_id:p.id,p_kind:p.kind,p_title:p.title,p_body:p.body,p_starts_at:p.starts_at,p_ends_at:p.ends_at,p_pinned:p.pinned,p_archived:p.archived,p_revision:p.revision})
 });
}
root.TableRecBusinessStorefront=Object.freeze({adapter,TYPES,ACCENTS});
if(typeof module==='object'&&module.exports)module.exports=root.TableRecBusinessStorefront;
})(typeof window==='object'?window:globalThis);
