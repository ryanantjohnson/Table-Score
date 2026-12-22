// Website fields ride the existing restaurant search response. No additional API call or persistent cache write.
export function safeRunItWebsite(value){
 if(typeof value!=='string'||!value.trim())return null;
 try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)&&url.hostname&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
export function withRunItWebsites(payload,places){
 return {...payload,restaurants:payload.restaurants.map(restaurant=>{
  const website=safeRunItWebsite(places.get(restaurant.place_id)?.websiteUri);
  return website?{...restaurant,website}:{...restaurant};
 })};
}
