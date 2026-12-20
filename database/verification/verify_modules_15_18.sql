-- Catalog and integrity checks for migration 006. Run as database owner after migrations 001–006.
select t.table_name,c.relrowsecurity as rls_enabled
from information_schema.tables t join pg_namespace n on n.nspname=t.table_schema
join pg_class c on c.relnamespace=n.oid and c.relname=t.table_name
where t.table_schema='public' and t.table_type='BASE TABLE'
and t.table_name in ('institutions','institution_departments','institution_memberships') order by t.table_name;

select schemaname,tablename,policyname,cmd,roles from pg_policies
where schemaname='public' and tablename in ('institutions','institution_departments','institution_memberships','profiles')
order by tablename,policyname;

select indexname,tablename,indexdef from pg_indexes
where schemaname='public' and tablename in ('institutions','institution_departments','institution_memberships') order by tablename,indexname;

select p.proname,pg_get_function_identity_arguments(p.oid) as arguments,p.prosecdef as security_definer,p.proacl
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('admin_set_account_active','validate_institution_membership') order by p.proname;

select event_object_table,trigger_name,action_timing,event_manipulation
from information_schema.triggers where trigger_schema='public'
and event_object_table in ('institutions','institution_departments','institution_memberships')
order by event_object_table,trigger_name;

select id,name,institution_type,is_active from public.institutions order by name;
select institution_id,user_id,membership_role,status,verified_by,verified_at from public.institution_memberships order by created_at desc;

-- Expected zero rows: department and membership department relationships never cross institutions.
select m.id,m.institution_id,d.institution_id as department_institution
from public.institution_memberships m join public.institution_departments d on d.id=m.department_id
where m.institution_id<>d.institution_id;

-- Review registered private buckets and configured file limits (no policy changes are made by this script).
select id,name,public,file_size_limit,allowed_mime_types from storage.buckets where id in ('avatars','learner-evidence') order by id;
select schemaname,tablename,policyname,cmd,roles from pg_policies where schemaname='storage' and tablename='objects' order by policyname;
