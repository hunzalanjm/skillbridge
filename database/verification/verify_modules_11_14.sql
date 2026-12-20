-- Run as the Supabase database owner after 005_analytics_industry_gaps_notifications.sql.
-- This is catalog verification only; authenticated RLS scenarios are documented in database/README.md.
select t.table_name, c.relrowsecurity as rls_enabled
from information_schema.tables t
join pg_namespace n on n.nspname=t.table_schema
join pg_class c on c.relnamespace=n.oid and c.relname=t.table_name
where t.table_schema='public' and t.table_type='BASE TABLE'
  and t.table_name in ('industry_sectors','industry_job_families','industry_roles','industry_framework_versions',
    'industry_competencies','industry_skill_catalog','industry_requirements','industry_requirement_skills',
    'gap_analyses','gap_analysis_results','notification_preferences','notifications','industry_announcements')
order by t.table_name;

select schemaname, tablename, policyname, cmd, roles
from pg_policies
where schemaname='public' and tablename in ('industry_sectors','industry_job_families','industry_roles',
 'industry_framework_versions','industry_competencies','industry_skill_catalog','industry_requirements',
 'industry_requirement_skills','gap_analyses','gap_analysis_results','notification_preferences','notifications','industry_announcements')
order by tablename, policyname;

select indexname, tablename, indexdef
from pg_indexes
where schemaname='public' and tablename in ('industry_roles','industry_requirements','industry_requirement_skills',
 'gap_analyses','gap_analysis_results','notifications')
order by tablename, indexname;

select p.proname, pg_get_function_identity_arguments(p.oid) as arguments,
       p.prosecdef as security_definer, p.proacl
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('run_industry_gap_analysis','module14_notify','require_draft_framework','notify_industry_version_active')
order by p.proname;

select event_object_table, trigger_name, action_timing, event_manipulation, action_statement
from information_schema.triggers
where trigger_schema='public' and (event_object_table in ('industry_sectors','industry_job_families','industry_roles',
 'industry_framework_versions','industry_competencies','industry_skill_catalog','industry_requirements',
 'industry_requirement_skills','evaluations','mentor_assignments','project_comments','skill_reviews','learner_skills',
 'evidence','evidence_reviews','gap_analyses','industry_announcements'))
order by event_object_table, trigger_name, event_manipulation;

-- Expected result: zero rows; mapping relationships must resolve through their foreign keys.
select m.requirement_id, m.skill_id
from public.industry_requirement_skills m
left join public.industry_requirements r on r.id=m.requirement_id
left join public.industry_skill_catalog s on s.id=m.skill_id
where r.id is null or s.id is null;

-- Verify current framework versions; historical gap snapshots remain tied to their original version.
select r.title, v.version, v.status, count(req.id) filter(where req.active) as active_requirements
from public.industry_roles r
left join public.industry_framework_versions v on v.role_id=r.id
left join public.industry_requirements req on req.version_id=v.id
group by r.title,v.version,v.status
order by r.title,v.version;
