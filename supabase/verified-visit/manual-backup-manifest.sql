-- Aggregate only. Run on production beside the export and on the offline restore.
select
  (select count(*) from public.restaurants) as restaurants,
  (select count(*) from public.restaurants where latitude is null or longitude is null) as incomplete,
  (select count(*) from public.ratings) as ratings,
  (select count(*) from public.ratings where verified_visit is true) as verified,
  (select count(*) from public.ratings v join public.restaurants r on r.id=v.restaurant_id
   where (r.latitude is null or r.longitude is null) and v.verified_visit is false
     and v.visit_latitude is not null and v.visit_longitude is not null) as candidates,
  (select count(*) from public.rating_photos) as rating_photo_rows,
  (select count(*) from public.rating_comments) as rating_comment_rows,
  (select count(*) from storage.buckets) as storage_buckets,
  (select count(*) from storage.objects) as storage_object_rows;
