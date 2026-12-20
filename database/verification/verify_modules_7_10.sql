-- Run as database owner after migrations 001–004.
select name, to_regclass('public.' || name) as table_name
from (values ('mentor_assignments'),('learner_skills'),('skill_reviews'),('projects'),('project_skills'),('project_tasks'),('evidence'),('evidence_reviews'),('evaluations'),('evaluation_scores'),('evaluation_revisions')) v(name);
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies where (schemaname='public' and tablename in ('mentor_assignments','learner_skills','skill_reviews','projects','project_tasks','project_comments','evidence','evidence_reviews','evaluations','evaluation_scores','evaluation_revisions'))
   or (schemaname='storage' and tablename='objects' and policyname='evidence_assigned_mentor_read') order by schemaname, tablename, policyname;
select id, name, public, file_size_limit, allowed_mime_types from storage.buckets where id='learner-evidence';
select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('mentor_assignments','learner_skills','skill_reviews','projects','project_skills','project_tasks','evidence','evidence_reviews','evaluations','evaluation_scores','evaluation_revisions') order by c.relname;
select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition from pg_constraint where conrelid in ('public.evidence'::regclass,'public.evaluations'::regclass,'public.evaluation_scores'::regclass) order by 1,2;
