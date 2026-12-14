export async function recordRestaurantEvidence(client: any, restaurants: any[]): Promise<boolean> {
  const places = restaurants.filter(place => /^[A-Za-z0-9_-]{1,255}$/.test(place?.google_place_id || ""))
    .slice(0, 100)
    .map(place => ({
      place_id: place.google_place_id,
      latitude: typeof place.latitude === "number" && Number.isFinite(place.latitude) ? place.latitude : null,
      longitude: typeof place.longitude === "number" && Number.isFinite(place.longitude) ? place.longitude : null,
    }));
  if (!places.length) return true;
  const { error } = await client.rpc("record_google_food_place_evidence", { p_places: places });
  return !error;
}

export async function reserveRestaurantGoogleCalls(client: any, units: number): Promise<boolean> {
  const { data, error } = await client.rpc("reserve_restaurant_google_search", { p_units: units });
  return !error && data === true;
}
