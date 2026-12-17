-- SkillBridge foundational schema. Execute once in Supabase SQL Editor.
create extension if not exists pgcrypto;
do $$ begin create type public.app_role as enum ('learner','mentor','admin'); exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 1 and 160),
  email text not null,
  phone text,
  role public.app_role not null default 'learner',
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists profiles_email_lower_idx on public.profiles(lower(email));
create index if not exists profiles_role_idx on public.profiles(role);

create table if not exists public.institutions (
  id uuid primary key default gen_random_uuid(), name text not null unique,
  institution_type text not null default 'other', website text,
  is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.learner_profiles (
  id uuid primary key references public.profiles(id) on delete cascade,
  education_level text not null, institution_id uuid references public.institutions(id) on delete set null,
  department text, enrollment_number text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists learner_institution_idx on public.learner_profiles(institution_id);
create table if not exists public.mentor_profiles (
  id uuid primary key references public.profiles(id) on delete cascade,
  designation text not null, organization text not null,
  areas_of_expertise text[] not null default '{}', years_of_experience integer not null check (years_of_experience between 0 and 70), bio text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists learner_profiles_updated_at on public.learner_profiles;
create trigger learner_profiles_updated_at before update on public.learner_profiles for each row execute function public.touch_updated_at();
drop trigger if exists mentor_profiles_updated_at on public.mentor_profiles;
create trigger mentor_profiles_updated_at before update on public.mentor_profiles for each row execute function public.touch_updated_at();
drop trigger if exists institutions_updated_at on public.institutions;
create trigger institutions_updated_at before update on public.institutions for each row execute function public.touch_updated_at();

create or replace function public.current_app_role() returns public.app_role language sql stable security definer set search_path = '' as $$ select role from public.profiles where id = (select auth.uid()) and is_active $$;
revoke all on function public.current_app_role() from public;
grant execute on function public.current_app_role() to authenticated;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_role public.app_role; v_name text;
begin
  if coalesce(new.raw_user_meta_data->>'role','learner') not in ('learner','mentor') then raise exception 'Unsupported public role'; end if;
  v_role := (coalesce(new.raw_user_meta_data->>'role','learner'))::public.app_role;
  v_name := nullif(trim(new.raw_user_meta_data->>'full_name'),'');
  if v_name is null then raise exception 'Full name is required'; end if;
  if new.email is null then raise exception 'Email is required'; end if;
  insert into public.profiles(id,full_name,email,phone,role)
    values(new.id,v_name,new.email,new.raw_user_meta_data->>'phone',v_role);
  if v_role='learner' then
    if nullif(trim(new.raw_user_meta_data->>'education_level'),'') is null then raise exception 'Education level is required'; end if;
    insert into public.learner_profiles(id,education_level)
      values(new.id,trim(new.raw_user_meta_data->>'education_level'));
  elsif v_role='mentor' then
    if nullif(trim(new.raw_user_meta_data->>'designation'),'') is null
       or nullif(trim(new.raw_user_meta_data->>'organization'),'') is null then
      raise exception 'Mentor designation and organization are required';
    end if;
    insert into public.mentor_profiles(id,designation,organization,areas_of_expertise,years_of_experience)
      values(new.id,trim(new.raw_user_meta_data->>'designation'),trim(new.raw_user_meta_data->>'organization'),
        case when jsonb_typeof(new.raw_user_meta_data->'areas_of_expertise')='array'
          then array(select jsonb_array_elements_text(new.raw_user_meta_data->'areas_of_expertise')) else '{}'::text[] end,
        case when coalesce(new.raw_user_meta_data->>'years_of_experience','') ~ '^\d{1,2}$'
          then (new.raw_user_meta_data->>'years_of_experience')::integer else -1 end);
  end if;
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.learner_profiles enable row level security;
alter table public.mentor_profiles enable row level security;
alter table public.institutions enable row level security;
drop policy if exists profile_self_read on public.profiles;
create policy profile_self_read on public.profiles for select to authenticated using (id=(select auth.uid()) or (select public.current_app_role())='admin');
drop policy if exists profile_self_update on public.profiles;
create policy profile_self_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()) and role=(select public.current_app_role()) and is_active);
drop policy if exists profile_admin_manage on public.profiles;
create policy profile_admin_manage on public.profiles for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;
grant insert, update, delete on public.profiles to service_role;
drop policy if exists learner_self_all on public.learner_profiles;
drop policy if exists learner_self_read on public.learner_profiles;
create policy learner_self_read on public.learner_profiles for select to authenticated using((id=(select auth.uid()) and (select public.current_app_role())='learner') or (select public.current_app_role())='admin');
drop policy if exists learner_self_update on public.learner_profiles;
create policy learner_self_update on public.learner_profiles for update to authenticated using(id=(select auth.uid()) and (select public.current_app_role())='learner') with check(id=(select auth.uid()) and (select public.current_app_role())='learner');
drop policy if exists learner_admin_all on public.learner_profiles;
create policy learner_admin_all on public.learner_profiles for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
revoke all on public.learner_profiles from anon, authenticated;
grant select, update (education_level,institution_id,department,enrollment_number) on public.learner_profiles to authenticated;
grant all on public.learner_profiles to service_role;
drop policy if exists mentor_self_all on public.mentor_profiles;
drop policy if exists mentor_self_read on public.mentor_profiles;
create policy mentor_self_read on public.mentor_profiles for select to authenticated using((id=(select auth.uid()) and (select public.current_app_role())='mentor') or (select public.current_app_role())='admin');
drop policy if exists mentor_self_update on public.mentor_profiles;
create policy mentor_self_update on public.mentor_profiles for update to authenticated using(id=(select auth.uid()) and (select public.current_app_role())='mentor') with check(id=(select auth.uid()) and (select public.current_app_role())='mentor');
drop policy if exists mentor_admin_all on public.mentor_profiles;
create policy mentor_admin_all on public.mentor_profiles for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
revoke all on public.mentor_profiles from anon, authenticated;
grant select, update (designation,organization,areas_of_expertise,years_of_experience,bio) on public.mentor_profiles to authenticated;
grant all on public.mentor_profiles to service_role;
drop policy if exists active_institutions_read on public.institutions;
create policy active_institutions_read on public.institutions for select to authenticated using(is_active or (select public.current_app_role())='admin');
drop policy if exists institution_admin_manage on public.institutions;
create policy institution_admin_manage on public.institutions for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
revoke all on public.institutions from anon, authenticated;
grant select on public.institutions to authenticated;
grant insert,update,delete on public.institutions to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('avatars','avatars',false,5242880,array['image/jpeg','image/png','image/webp']),
 ('learner-evidence','learner-evidence',false,20971520,array['application/pdf','image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
drop policy if exists avatar_owner_access on storage.objects;
drop policy if exists avatar_owner_access on storage.objects;
create policy avatar_owner_access on storage.objects for all to authenticated
using (
  bucket_id='avatars'
  and (
    (storage.foldername(name))[1]=(select auth.uid())::text
    or (select public.current_app_role())='admin'
  )
)
with check (
  bucket_id='avatars'
  and (
    (storage.foldername(name))[1]=(select auth.uid())::text
    or (select public.current_app_role())='admin'
  )
);
drop policy if exists evidence_owner_access on storage.objects;
create policy evidence_owner_access on storage.objects for all to authenticated
using (bucket_id='learner-evidence' and (
  ((storage.foldername(name))[1]=(select auth.uid())::text and (select public.current_app_role())='learner')
  or (select public.current_app_role())='admin'
))
with check (bucket_id='learner-evidence' and (
  ((storage.foldername(name))[1]=(select auth.uid())::text and (select public.current_app_role())='learner')
  or (select public.current_app_role())='admin'
));

-- Bootstrap is intentionally a separately reviewed operator script; never run as an application user.
