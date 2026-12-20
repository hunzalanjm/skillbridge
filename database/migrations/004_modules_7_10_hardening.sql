-- Forward-only completion and hardening for Modules 7–10.
-- Apply after 003_progress_modules.sql. This migration is intentionally not rerunnable.

alter table public.learner_skills add column recommendations text not null default '', add column archived boolean not null default false;
alter table public.skill_reviews add column recommendation text not null default '';
alter table public.projects
  add column objectives text not null default '',
  add column expected_completion_date date,
  add column actual_completion_date date;
create table public.project_skills (
  project_id uuid not null references public.projects(id) on delete cascade,
  skill_id uuid not null references public.learner_skills(id) on delete cascade,
  primary key(project_id, skill_id)
);
alter table public.project_skills enable row level security;
grant select, insert, delete on public.project_skills to authenticated;
create policy project_skill_read on public.project_skills for select to authenticated using (
  exists(select 1 from public.projects p where p.id=project_id and (p.learner_id=auth.uid() or public.is_assigned_mentor(p.learner_id) or (select public.current_app_role())='admin'))
);
create policy project_skill_write on public.project_skills for all to authenticated using (
  exists(select 1 from public.projects p where p.id=project_id and (p.learner_id=auth.uid() or (select public.current_app_role())='admin'))
) with check (
  exists(select 1 from public.projects p join public.learner_skills s on s.learner_id=p.learner_id where p.id=project_id and s.id=skill_id and (p.learner_id=auth.uid() or (select public.current_app_role())='admin'))
);
alter table public.project_tasks
  add column description text not null default '',
  add column updated_at timestamptz not null default now();
alter table public.evidence add column updated_at timestamptz not null default now();
alter table public.evidence add constraint evidence_file_path_owner check (file_path is null or file_path like learner_id::text || '/%');
alter table public.evidence add constraint evidence_https_url check (external_url is null or external_url ~ '^https://');
alter table public.evaluations
  add column context text not null default '',
  add column evaluation_period text not null default '',
  add column related_skill_ids uuid[] not null default '{}',
  add column related_project_ids uuid[] not null default '{}',
  add column overall_score numeric(3,2),
  add column revision_of uuid references public.evaluations(id),
  add column revision_number integer not null default 1 check (revision_number > 0),
  add column updated_at timestamptz not null default now();
alter table public.evaluations add constraint evaluation_overall_score_range check (overall_score is null or overall_score between 1 and 5);
alter table public.evaluations add constraint evaluation_published_time check ((status = 'Draft' and published_at is null) or (status = 'Published' and published_at is not null));
alter table public.evaluation_scores add constraint evaluation_criterion_valid check (criterion in ('Technical Knowledge','Practical Implementation','Problem Solving','Communication','Code Quality','Documentation','Professional Skills'));

create table public.evaluation_revisions (
  id uuid primary key default gen_random_uuid(),
  evaluation_id uuid not null references public.evaluations(id) on delete cascade,
  editor_id uuid not null references public.profiles(id),
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index evaluation_revisions_eval_idx on public.evaluation_revisions(evaluation_id, created_at desc);
alter table public.evaluation_revisions enable row level security;
grant select, insert on public.evaluation_revisions to authenticated;
create policy evaluation_revision_read on public.evaluation_revisions for select to authenticated using (
  exists(select 1 from public.evaluations e where e.id=evaluation_id and (e.mentor_id=auth.uid() or (e.learner_id=auth.uid() and e.status='Published') or (select public.current_app_role())='admin'))
);
create policy evaluation_revision_add on public.evaluation_revisions for insert to authenticated with check (
  editor_id=auth.uid() and exists(select 1 from public.evaluations e where e.id=evaluation_id and e.mentor_id=auth.uid() and public.is_assigned_mentor(e.learner_id) and e.status='Published')
);

create or replace function public.touch_progress_updated_at() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end $$;
create trigger learner_skills_updated_at before update on public.learner_skills for each row execute function public.touch_progress_updated_at();
create trigger projects_updated_at before update on public.projects for each row execute function public.touch_progress_updated_at();
create trigger project_tasks_updated_at before update on public.project_tasks for each row execute function public.touch_progress_updated_at();
create trigger evidence_updated_at before update on public.evidence for each row execute function public.touch_progress_updated_at();
create trigger evaluations_updated_at before update on public.evaluations for each row execute function public.touch_progress_updated_at();

-- Restrict learner edits to self-reported fields. RLS alone is row-level, so column grants matter here.
revoke update on public.learner_skills from authenticated;
revoke delete on public.learner_skills from authenticated;
grant update (name, category, claimed_level, description, archived) on public.learner_skills to authenticated;
drop policy skill_access on public.learner_skills;
create policy skill_access on public.learner_skills for all to authenticated using (
  (learner_id=auth.uid()) or (not archived and public.is_assigned_mentor(learner_id)) or (select public.current_app_role())='admin'
) with check (learner_id=auth.uid() or (select public.current_app_role())='admin');
create or replace function public.apply_skill_review() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.learner_skills set verification_status=new.status, verified_level=new.verified_level, recommendations=new.recommendation
  where id=new.skill_id;
  return new;
end $$;
revoke all on function public.apply_skill_review() from public, anon, authenticated;
create trigger skill_review_apply after insert on public.skill_reviews for each row execute function public.apply_skill_review();
create or replace function public.reset_skill_claim_review() returns trigger language plpgsql set search_path='' as $$
begin
  if new.name is distinct from old.name or new.category is distinct from old.category or new.claimed_level is distinct from old.claimed_level or new.description is distinct from old.description then
    new.verification_status := 'Pending'; new.verified_level := null; new.recommendations := '';
  end if;
  return new;
end $$;
create trigger learner_skill_claim_changed before update of name,category,claimed_level,description on public.learner_skills for each row execute function public.reset_skill_claim_review();
revoke update on public.projects, public.project_tasks, public.evidence from authenticated;
grant update (title, description, objectives, technologies, start_date, expected_completion_date, actual_completion_date, status, archived) on public.projects to authenticated;
grant update (title, description, status, priority, due_date) on public.project_tasks to authenticated;
grant update (title, description, evidence_type, project_id, task_id, skill_id, file_path, external_url) on public.evidence to authenticated;
create or replace function public.apply_evidence_review() returns trigger language plpgsql security definer set search_path='' as $$
begin update public.evidence set status=new.status where id=new.evidence_id; return new; end $$;
revoke all on function public.apply_evidence_review() from public, anon, authenticated;
create trigger evidence_review_apply after insert on public.evidence_reviews for each row execute function public.apply_evidence_review();
create policy skill_review_learner_read on public.skill_reviews for select to authenticated using (
  exists(select 1 from public.learner_skills s where s.id=skill_id and s.learner_id=auth.uid())
);
create policy skill_review_assigned_history_read on public.skill_reviews for select to authenticated using (
  exists(select 1 from public.learner_skills s where s.id=skill_id and public.is_assigned_mentor(s.learner_id))
);
create policy evidence_review_learner_read on public.evidence_reviews for select to authenticated using (
  exists(select 1 from public.evidence e where e.id=evidence_id and e.learner_id=auth.uid())
);
create policy evidence_review_assigned_history_read on public.evidence_reviews for select to authenticated using (
  exists(select 1 from public.evidence e where e.id=evidence_id and public.is_assigned_mentor(e.learner_id))
);

create or replace function public.prevent_published_evaluation_edit() returns trigger language plpgsql set search_path='' as $$
begin
  if old.status='Published' then raise exception 'Published evaluations are immutable; create a revision'; end if;
  return new;
end $$;
create trigger evaluation_immutable_published before update on public.evaluations for each row execute function public.prevent_published_evaluation_edit();

-- Reject cross-learner links even when a record ID is guessed or submitted manually.
create or replace function public.validate_progress_links() returns trigger language plpgsql set search_path='' as $$
declare owner_id uuid;
begin
  if tg_table_name='evidence' then
    if new.project_id is not null then select learner_id into owner_id from public.projects where id=new.project_id; if owner_id is distinct from new.learner_id then raise exception 'Invalid project relationship'; end if; end if;
    if new.skill_id is not null then select learner_id into owner_id from public.learner_skills where id=new.skill_id; if owner_id is distinct from new.learner_id then raise exception 'Invalid skill relationship'; end if; end if;
    if new.task_id is not null then select p.learner_id into owner_id from public.project_tasks t join public.projects p on p.id=t.project_id where t.id=new.task_id; if owner_id is distinct from new.learner_id or (new.project_id is not null and not exists(select 1 from public.project_tasks where id=new.task_id and project_id=new.project_id)) then raise exception 'Invalid task relationship'; end if; end if;
  elsif tg_table_name='project_tasks' then
    if new.project_id is distinct from old.project_id then raise exception 'Task project cannot be changed'; end if;
  end if;
  return new;
end $$;
create trigger evidence_validate_links before insert or update on public.evidence for each row execute function public.validate_progress_links();
create trigger task_project_immutable before update of project_id on public.project_tasks for each row execute function public.validate_progress_links();

-- Mentors may read a private evidence object only when its path belongs to an active assignment.
create policy evidence_assigned_mentor_read on storage.objects for select to authenticated using (
  bucket_id='learner-evidence' and exists (
    select 1 from public.evidence e where e.file_path=name and public.is_assigned_mentor(e.learner_id)
  )
);

create or replace function public.evaluation_score_average(target uuid) returns numeric language sql stable set search_path='' as $$
  select round(avg(score)::numeric,2) from public.evaluation_scores where evaluation_id=target
$$;
revoke all on function public.evaluation_score_average(uuid) from public,anon;
grant execute on function public.evaluation_score_average(uuid) to authenticated;

create index learner_skills_status_idx on public.learner_skills(verification_status, learner_id);
create index projects_status_idx on public.projects(learner_id,status);
create index evidence_project_task_idx on public.evidence(project_id,task_id);
create index evaluations_mentor_idx on public.evaluations(mentor_id,status,updated_at desc);
create or replace function public.validate_mentor_assignment() returns trigger language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from public.profiles where id=new.mentor_id and role='mentor' and is_active)
     or not exists(select 1 from public.profiles where id=new.learner_id and role='learner' and is_active) then
    raise exception 'Assignments require an active mentor and an active learner';
  end if;
  return new;
end $$;
create trigger mentor_assignment_roles before insert or update on public.mentor_assignments for each row execute function public.validate_mentor_assignment();
