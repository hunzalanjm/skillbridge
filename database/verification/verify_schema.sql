-- Run after migrations as a project owner in Supabase SQL Editor.
-- Each result set should contain the required rows and report no missing objects.
with required(name) as (values ('profiles'),('learner_profiles'),('mentor_profiles'),('institutions'))
select r.name as required_table, to_regclass('public.'||r.name) is not null as exists
from required r order by r.name;

select table_name,column_name,data_type,is_nullable
from information_schema.columns where table_schema='public'
 and table_name in ('profiles','learner_profiles','mentor_profiles','institutions')
order by table_name,ordinal_position;

-- Migration 002 check: all five learner profile fields should exist after applying it.
select required.column_name, (actual.column_name is not null) as exists
from (values ('bio'),('degree_program'),('graduation_year'),('career_interests'),('career_objective')) as required(column_name)
left join information_schema.columns actual on actual.table_schema='public'
 and actual.table_name='learner_profiles' and actual.column_name=required.column_name
order by required.column_name;

select tc.table_name,tc.constraint_name,tc.constraint_type,kcu.column_name,
 ccu.table_name as referenced_table,ccu.column_name as referenced_column
from information_schema.table_constraints tc
left join information_schema.key_column_usage kcu on tc.constraint_name=kcu.constraint_name and tc.constraint_schema=kcu.constraint_schema
left join information_schema.constraint_column_usage ccu on ccu.constraint_name=tc.constraint_name and ccu.constraint_schema=tc.constraint_schema
where tc.table_schema='public' and tc.table_name in ('profiles','learner_profiles','mentor_profiles','institutions')
order by tc.table_name,tc.constraint_type,tc.constraint_name;

select tablename,indexname,indexdef from pg_indexes where schemaname='public'
 and tablename in ('profiles','learner_profiles','mentor_profiles','institutions') order by tablename,indexname;

select c.relname as table_name,c.relrowsecurity as rls_enabled,c.relforcerowsecurity as force_rls
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('profiles','learner_profiles','mentor_profiles','institutions') order by c.relname;
select schemaname,tablename,policyname,cmd,roles,qual,with_check from pg_policies
where (schemaname='public' and tablename in ('profiles','learner_profiles','mentor_profiles','institutions'))
 or (schemaname='storage' and tablename='objects') order by schemaname,tablename,policyname;

select p.proname,pg_get_function_identity_arguments(p.oid) as args,p.prosecdef as security_definer,
 (select cfg.setting from unnest(coalesce(p.proconfig, '{}'::text[])) as cfg(setting)
   where cfg.setting like 'search_path=%' limit 1) as search_path
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('touch_updated_at','current_app_role','handle_new_user') order by p.proname;
select t.tgname,pg_get_triggerdef(t.oid) from pg_trigger t
where not t.tgisinternal and (t.tgrelid='auth.users'::regclass or t.tgrelid in ('public.profiles'::regclass,'public.learner_profiles'::regclass,'public.mentor_profiles'::regclass,'public.institutions'::regclass))
order by t.tgname;

select id,name,public,file_size_limit,allowed_mime_types from storage.buckets
where id in ('avatars','learner-evidence') order by id;

-- Role/profile consistency audit: expected result is zero rows.
select p.id,p.role,(lp.id is not null) as has_learner,(mp.id is not null) as has_mentor
from public.profiles p left join public.learner_profiles lp on lp.id=p.id
left join public.mentor_profiles mp on mp.id=p.id
where (p.role='learner' and (lp.id is null or mp.id is not null))
   or (p.role='mentor' and (mp.id is null or lp.id is not null))
   or (p.role='admin' and (lp.id is not null or mp.id is not null));
