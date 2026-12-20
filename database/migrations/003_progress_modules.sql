-- Modules 7-10. Run after 001_skillbridge_foundation.sql and 002_profile_management.sql.
create table public.mentor_assignments (
 id uuid primary key default gen_random_uuid(), mentor_id uuid not null references public.profiles(id) on delete cascade,
 learner_id uuid not null references public.profiles(id) on delete cascade, active boolean not null default true,
 created_at timestamptz not null default now(), unique(mentor_id,learner_id), check(mentor_id<>learner_id));
create table public.learner_skills (
 id uuid primary key default gen_random_uuid(), learner_id uuid not null references public.profiles(id) on delete cascade,
 name text not null check(length(trim(name)) between 1 and 120), category text not null check(category in ('Technical Skills','Soft Skills','Tools & Technologies','Domain Knowledge')),
 claimed_level text not null check(claimed_level in ('Beginner','Intermediate','Advanced','Expert')), description text not null default '',
 verified_level text check(verified_level in ('Beginner','Intermediate','Advanced','Expert')), verification_status text not null default 'Pending' check(verification_status in ('Pending','Verified','Needs Improvement','Not Verified')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.skill_reviews (
 id uuid primary key default gen_random_uuid(), skill_id uuid not null references public.learner_skills(id) on delete cascade,
 mentor_id uuid not null references public.profiles(id), status text not null check(status in ('Verified','Needs Improvement','Not Verified')),
 verified_level text check(verified_level in ('Beginner','Intermediate','Advanced','Expert')), comment text not null,
 created_at timestamptz not null default now());
create table public.projects (
 id uuid primary key default gen_random_uuid(), learner_id uuid not null references public.profiles(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 160), description text not null default '', technologies text[] not null default '{}',
 start_date date, end_date date, status text not null default 'Planning' check(status in ('Planning','In Progress','Completed','On Hold')),
 archived boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.project_tasks (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.projects(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 160), status text not null default 'To Do' check(status in ('To Do','In Progress','Completed')),
 priority text not null default 'Medium' check(priority in ('Low','Medium','High')), due_date date, created_at timestamptz not null default now());
create table public.project_comments (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.projects(id) on delete cascade,
 author_id uuid not null references public.profiles(id), body text not null check(length(trim(body)) between 1 and 4000), created_at timestamptz not null default now());
create table public.evidence (
 id uuid primary key default gen_random_uuid(), learner_id uuid not null references public.profiles(id) on delete cascade,
 project_id uuid references public.projects(id) on delete set null, task_id uuid references public.project_tasks(id) on delete set null,
 skill_id uuid references public.learner_skills(id) on delete set null, title text not null, description text not null default '',
 evidence_type text not null, file_path text, external_url text, status text not null default 'Pending' check(status in ('Pending','Under Review','Approved','Rejected','Revision Requested')),
 created_at timestamptz not null default now(), check ((file_path is null) <> (external_url is null)));
create table public.evidence_reviews (
 id uuid primary key default gen_random_uuid(), evidence_id uuid not null references public.evidence(id) on delete cascade,
 mentor_id uuid not null references public.profiles(id), status text not null check(status in ('Under Review','Approved','Rejected','Revision Requested')),
 feedback text not null, created_at timestamptz not null default now());
create table public.evaluations (
 id uuid primary key default gen_random_uuid(), learner_id uuid not null references public.profiles(id) on delete cascade,
 mentor_id uuid not null references public.profiles(id), status text not null default 'Draft' check(status in ('Draft','Published')),
 overall_feedback text not null default '', strengths text not null default '', improvement_areas text not null default '', recommendations text not null default '',
 created_at timestamptz not null default now(), published_at timestamptz);
create table public.evaluation_scores (
 id uuid primary key default gen_random_uuid(), evaluation_id uuid not null references public.evaluations(id) on delete cascade,
 criterion text not null, score integer not null check(score between 1 and 5), unique(evaluation_id,criterion));

create index on public.mentor_assignments(mentor_id,active); create index on public.mentor_assignments(learner_id,active);
create index on public.learner_skills(learner_id); create index on public.projects(learner_id); create index on public.project_tasks(project_id);
create index on public.evidence(learner_id,status); create index on public.evaluations(learner_id,status);
create function public.is_assigned_mentor(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.mentor_assignments where mentor_id=(select auth.uid()) and learner_id=target and active)
$$;
revoke all on function public.is_assigned_mentor(uuid) from public,anon; grant execute on function public.is_assigned_mentor(uuid) to authenticated;
do $$ declare t text; begin foreach t in array array['mentor_assignments','learner_skills','skill_reviews','projects','project_tasks','project_comments','evidence','evidence_reviews','evaluations','evaluation_scores'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
end loop; end $$;
create policy assignment_read on public.mentor_assignments for select to authenticated using (mentor_id=auth.uid() or learner_id=auth.uid() or (select public.current_app_role())='admin');
create policy assignment_admin on public.mentor_assignments for all to authenticated using ((select public.current_app_role())='admin') with check ((select public.current_app_role())='admin');
create policy skill_access on public.learner_skills for all to authenticated using (learner_id=auth.uid() or public.is_assigned_mentor(learner_id) or (select public.current_app_role())='admin') with check (learner_id=auth.uid() or (select public.current_app_role())='admin');
create policy skill_review_access on public.skill_reviews for all to authenticated using (mentor_id=auth.uid() or (select public.current_app_role())='admin') with check (mentor_id=auth.uid() and public.is_assigned_mentor((select learner_id from public.learner_skills where id=skill_id)) or (select public.current_app_role())='admin');
create policy project_access on public.projects for all to authenticated using (learner_id=auth.uid() or public.is_assigned_mentor(learner_id) or (select public.current_app_role())='admin') with check (learner_id=auth.uid() or (select public.current_app_role())='admin');
create policy task_access on public.project_tasks for all to authenticated using (exists(select 1 from public.projects p where p.id=project_id and (p.learner_id=auth.uid() or public.is_assigned_mentor(p.learner_id) or (select public.current_app_role())='admin')) ) with check (exists(select 1 from public.projects p where p.id=project_id and (p.learner_id=auth.uid() or (select public.current_app_role())='admin')));
create policy comment_access on public.project_comments for all to authenticated using (exists(select 1 from public.projects p where p.id=project_id and (p.learner_id=auth.uid() or public.is_assigned_mentor(p.learner_id) or (select public.current_app_role())='admin'))) with check (author_id=auth.uid() and exists(select 1 from public.projects p where p.id=project_id and (p.learner_id=auth.uid() or public.is_assigned_mentor(p.learner_id) or (select public.current_app_role())='admin')));
create policy evidence_access on public.evidence for all to authenticated using (learner_id=auth.uid() or public.is_assigned_mentor(learner_id) or (select public.current_app_role())='admin') with check (learner_id=auth.uid() or (select public.current_app_role())='admin');
create policy evidence_review_access on public.evidence_reviews for all to authenticated using (mentor_id=auth.uid() or (select public.current_app_role())='admin') with check (mentor_id=auth.uid() and public.is_assigned_mentor((select learner_id from public.evidence where id=evidence_id)) or (select public.current_app_role())='admin');
create policy evaluation_access on public.evaluations for all to authenticated using (mentor_id=auth.uid() or (learner_id=auth.uid() and status='Published') or (select public.current_app_role())='admin') with check ((mentor_id=auth.uid() and public.is_assigned_mentor(learner_id)) or (select public.current_app_role())='admin');
create policy score_access on public.evaluation_scores for all to authenticated using (exists(select 1 from public.evaluations e where e.id=evaluation_id and (e.mentor_id=auth.uid() or (e.learner_id=auth.uid() and e.status='Published') or (select public.current_app_role())='admin'))) with check (exists(select 1 from public.evaluations e where e.id=evaluation_id and e.mentor_id=auth.uid() and public.is_assigned_mentor(e.learner_id)));
