export function validCoordinates(lat,lng){
  return typeof lat==="number" && typeof lng==="number" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat)<=90 && Math.abs(lng)<=180 && (lat!==0||lng!==0);
}
const safePlaceId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,512}$/.test(id);
export async function resolveLocation({restaurant,readCache,reserve,lookup,writeCache}){
  if(!restaurant)return {status:"unavailable"};
  const {id,google_place_id:placeId,latitude,longitude}=restaurant;
  if(validCoordinates(latitude,longitude))return {status:"resolved",restaurant_id:id,google_place_id:placeId,latitude,longitude};
  if(!safePlaceId(placeId))return {status:"unavailable"};
  const cached=await readCache(placeId);
  if(cached&&Date.parse(cached.expires_at)>Date.now()&&validCoordinates(cached.latitude,cached.longitude)){
    return {status:"resolved",restaurant_id:id,google_place_id:placeId,latitude:cached.latitude,longitude:cached.longitude};
  }
  if(!await reserve())return {status:"limited"};
  const result=await lookup(placeId);
  if(result?.id!==placeId||!validCoordinates(result.location?.latitude,result.location?.longitude))return {status:"unavailable"};
  const coords={latitude:result.location.latitude,longitude:result.location.longitude};
  await writeCache(placeId,coords);
  return {status:"resolved",restaurant_id:id,google_place_id:placeId,...coords};
}
