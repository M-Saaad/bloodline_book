-- NOT APPLIED. Review, then run in the Supabase SQL editor.
-- Replaces animal-media storage policies so an object is readable only when
-- the first folder of its name is an animal id on a farm the user belongs to.
--
-- Column types checked before any cast (0001, 0003):
--   public.animals.id          uuid
--   public.animals.farm_id     uuid
--   public.farm_members.farm_id uuid
--   public.farm_members.user_id uuid
--   public.farm_members.role   text  ('owner' | 'manager' | 'hand')
--   storage.objects.name       text
--   storage.foldername(name)   text[]
-- The folder is text. Compare it to animals.id cast to text.
-- Do not cast the folder name to uuid: a non-uuid folder would fail the check.

do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and (
        coalesce(qual, '') ilike '%animal-media%'
        or coalesce(with_check, '') ilike '%animal-media%'
      )
  loop
    execute format('drop policy %I on storage.objects', pol.policyname);
  end loop;
end $$;

create policy animal_media_select
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'animal-media'
    and exists (
      select 1
      from public.animals a
      join public.farm_members m on m.farm_id = a.farm_id
      where a.id::text = (storage.foldername(name))[1]
        and m.user_id = (select auth.uid())
        and m.role in ('owner', 'manager', 'hand')
    )
  );

create policy animal_media_insert
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'animal-media'
    and exists (
      select 1
      from public.animals a
      join public.farm_members m on m.farm_id = a.farm_id
      where a.id::text = (storage.foldername(name))[1]
        and m.user_id = (select auth.uid())
        and m.role in ('owner', 'manager', 'hand')
    )
  );

create policy animal_media_update
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'animal-media'
    and exists (
      select 1
      from public.animals a
      join public.farm_members m on m.farm_id = a.farm_id
      where a.id::text = (storage.foldername(name))[1]
        and m.user_id = (select auth.uid())
        and m.role in ('owner', 'manager', 'hand')
    )
  )
  with check (
    bucket_id = 'animal-media'
    and exists (
      select 1
      from public.animals a
      join public.farm_members m on m.farm_id = a.farm_id
      where a.id::text = (storage.foldername(name))[1]
        and m.user_id = (select auth.uid())
        and m.role in ('owner', 'manager', 'hand')
    )
  );

create policy animal_media_delete
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'animal-media'
    and exists (
      select 1
      from public.animals a
      join public.farm_members m on m.farm_id = a.farm_id
      where a.id::text = (storage.foldername(name))[1]
        and m.user_id = (select auth.uid())
        and m.role in ('owner', 'manager')
    )
  );
