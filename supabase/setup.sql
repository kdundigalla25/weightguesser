-- Run this ONCE in the Supabase SQL editor, AFTER `npm run db:migrate`.
-- It creates the public image bucket and lets only admins upload to it.

-- 1) Helper that checks the admin flag. SECURITY DEFINER lets it read
--    public.profiles even though RLS blocks direct access to that table.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select is_admin from public.profiles where id = auth.uid()),
    false
  );
$$;

-- 2) Public bucket for object photos (anyone can view; images are not secret).
insert into storage.buckets (id, name, public)
values ('object-images', 'object-images', true)
on conflict (id) do nothing;

-- 3) Only admins can upload, replace or delete images.
drop policy if exists "Admins can upload object images" on storage.objects;
create policy "Admins can upload object images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'object-images' and public.is_admin());

drop policy if exists "Admins can update object images" on storage.objects;
create policy "Admins can update object images"
  on storage.objects for update to authenticated
  using (bucket_id = 'object-images' and public.is_admin());

drop policy if exists "Admins can delete object images" on storage.objects;
create policy "Admins can delete object images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'object-images' and public.is_admin());

-- 4) Make yourself an admin (sign up in the app first, then fill in your email):
-- update public.profiles set is_admin = true
-- where id = (select id from auth.users where email = 'you@example.com');
