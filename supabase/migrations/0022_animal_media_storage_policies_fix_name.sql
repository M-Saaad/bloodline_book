drop policy if exists animal_media_select on storage.objects;
drop policy if exists animal_media_insert on storage.objects;
drop policy if exists animal_media_update on storage.objects;
drop policy if exists animal_media_delete on storage.objects;

create policy animal_media_select on storage.objects for select to authenticated
using (bucket_id = 'animal-media' and (storage.foldername(objects.name))[1] in (
  select a.id::text from public.animals a join public.farm_members m on m.farm_id = a.farm_id
  where m.user_id = (select auth.uid()) and m.role in ('owner','manager','hand')));

create policy animal_media_insert on storage.objects for insert to authenticated
with check (bucket_id = 'animal-media' and (storage.foldername(objects.name))[1] in (
  select a.id::text from public.animals a join public.farm_members m on m.farm_id = a.farm_id
  where m.user_id = (select auth.uid()) and m.role in ('owner','manager','hand')));

create policy animal_media_update on storage.objects for update to authenticated
using (bucket_id = 'animal-media' and (storage.foldername(objects.name))[1] in (
  select a.id::text from public.animals a join public.farm_members m on m.farm_id = a.farm_id
  where m.user_id = (select auth.uid()) and m.role in ('owner','manager','hand')))
with check (bucket_id = 'animal-media' and (storage.foldername(objects.name))[1] in (
  select a.id::text from public.animals a join public.farm_members m on m.farm_id = a.farm_id
  where m.user_id = (select auth.uid()) and m.role in ('owner','manager','hand')));

create policy animal_media_delete on storage.objects for delete to authenticated
using (bucket_id = 'animal-media' and (storage.foldername(objects.name))[1] in (
  select a.id::text from public.animals a join public.farm_members m on m.farm_id = a.farm_id
  where m.user_id = (select auth.uid()) and m.role in ('owner','manager')));
