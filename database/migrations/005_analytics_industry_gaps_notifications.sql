-- Modules 11–14. Apply after 004_modules_7_10_hardening.sql.
-- Industry framework records are Admin-authored; no unverifiable sample data is seeded.
begin;
create table public.industry_sectors (
 id uuid primary key default gen_random_uuid(), name text not null unique check(length(trim(name)) between 2 and 120),
 description text not null default '', active boolean not null default true, created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.industry_job_families (
 id uuid primary key default gen_random_uuid(), sector_id uuid not null references public.industry_sectors(id) on delete restrict,
 name text not null check(length(trim(name)) between 2 and 120), description text not null default '', active boolean not null default true,
 created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(sector_id,name));
create table public.industry_roles (
 id uuid primary key default gen_random_uuid(), sector_id uuid not null references public.industry_sectors(id) on delete restrict,
 family_id uuid references public.industry_job_families(id) on delete restrict, title text not null check(length(trim(title)) between 2 and 160),
 description text not null default '', experience_level text not null default 'All levels' check(experience_level in ('Entry','Intermediate','Senior','All levels')),
 active boolean not null default true, created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index industry_roles_sector_idx on public.industry_roles(sector_id,active);
create table public.industry_framework_versions (
 id uuid primary key default gen_random_uuid(), role_id uuid not null references public.industry_roles(id) on delete restrict,
 version integer not null check(version>0), status text not null default 'Draft' check(status in ('Draft','Active','Archived')),
 change_description text not null default '', effective_date date, created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(role_id,version));
create unique index industry_one_active_version on public.industry_framework_versions(role_id) where status='Active';
create table public.industry_competencies (
 id uuid primary key default gen_random_uuid(), name text not null unique check(length(trim(name)) between 2 and 160),
 description text not null default '', category text not null default 'Technical', evidence_criteria text not null default '',
 active boolean not null default true, created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
-- Canonical Admin-managed names map private learner skills without exposing other learners' records.
create table public.industry_skill_catalog (
 id uuid primary key default gen_random_uuid(), name text not null unique check(length(trim(name)) between 2 and 120),
 category text not null check(category in ('Technical Skills','Soft Skills','Tools & Technologies','Domain Knowledge')),
 description text not null default '', active boolean not null default true, created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.industry_requirements (
 id uuid primary key default gen_random_uuid(), version_id uuid not null references public.industry_framework_versions(id) on delete restrict,
 competency_id uuid not null references public.industry_competencies(id) on delete restrict,
 required_level text not null check(required_level in ('Beginner','Intermediate','Advanced','Expert')),
 weight smallint not null default 2 check(weight between 1 and 4), mandatory boolean not null default true, evidence_required boolean not null default false,
 active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(version_id,competency_id));
-- Weight: 1 low, 2 medium, 3 high, 4 critical.
create index industry_requirements_version_idx on public.industry_requirements(version_id,active);
create table public.industry_requirement_skills (
 requirement_id uuid not null references public.industry_requirements(id) on delete cascade,
 skill_id uuid not null references public.industry_skill_catalog(id) on delete restrict, primary key(requirement_id,skill_id));
create index industry_mapping_skill_idx on public.industry_requirement_skills(skill_id);

create table public.gap_analyses (
 id uuid primary key default gen_random_uuid(), learner_id uuid not null references public.profiles(id) on delete cascade,
 version_id uuid not null references public.industry_framework_versions(id) on delete restrict, role_title text not null, framework_version integer not null,
 calculation_version text not null default 'skillbridge-gap-v1', weighted_coverage numeric(5,2) not null check(weighted_coverage between 0 and 100),
 total_requirements integer not null check(total_requirements>=0), mandatory_requirements integer not null check(mandatory_requirements>=0),
 met_requirements integer not null check(met_requirements>=0), summary text not null, requirement_snapshot jsonb not null, created_at timestamptz not null default now());
create index gap_analyses_learner_date_idx on public.gap_analyses(learner_id,created_at desc);
create table public.gap_analysis_results (
 id uuid primary key default gen_random_uuid(), analysis_id uuid not null references public.gap_analyses(id) on delete cascade,
 requirement_id uuid references public.industry_requirements(id) on delete set null, competency_name text not null,
 competency_description text not null, required_level text not null, required_weight smallint not null check(required_weight between 1 and 4),
 mandatory boolean not null, evidence_required boolean not null, supported_level text, verification_state text not null, evidence_state text not null,
 gap_levels smallint, severity text not null, recommendation text not null, created_at timestamptz not null default now());
create index gap_results_analysis_idx on public.gap_analysis_results(analysis_id,severity);

create table public.notification_preferences (
 user_id uuid primary key references public.profiles(id) on delete cascade, skill_reviews boolean not null default true,
 evidence_reviews boolean not null default true, project_updates boolean not null default true, evaluations boolean not null default true,
 industry_updates boolean not null default true, announcements boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.notifications (
 id uuid primary key default gen_random_uuid(), recipient_id uuid not null references public.profiles(id) on delete cascade,
 notification_type text not null check(notification_type in ('skill_review','skill_submitted','evidence_review','evidence_submitted','evaluation_published','assignment','gap_analysis','project_comment','announcement','industry_update')),
 title text not null check(length(title) between 1 and 160), message text not null check(length(message) between 1 and 1000),
 entity_type text, entity_id uuid, destination text, priority text not null default 'normal' check(priority in ('normal','high')),
 event_key text not null, read_at timestamptz, archived_at timestamptz, created_at timestamptz not null default now(), unique(recipient_id,event_key));
create index notifications_inbox_idx on public.notifications(recipient_id,created_at desc) where archived_at is null;
create table public.industry_announcements (
 id uuid primary key default gen_random_uuid(), title text not null check(length(trim(title)) between 2 and 160),
 body text not null check(length(trim(body)) between 2 and 8000), target_roles public.app_role[] not null default array['learner','mentor']::public.app_role[],
 target_institution_id uuid references public.institutions(id) on delete set null,
 status text not null default 'Draft' check(status in ('Draft','Published','Archived')), published_at timestamptz, expires_at timestamptz,
 created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(expires_at is null or published_at is null or expires_at>published_at));

create or replace function public.module14_touch_updated_at() returns trigger language plpgsql set search_path='' as $$ begin new.updated_at=now(); return new; end $$;
create trigger sector_touch before update on public.industry_sectors for each row execute function public.module14_touch_updated_at();
create trigger family_touch before update on public.industry_job_families for each row execute function public.module14_touch_updated_at();
create trigger role_touch before update on public.industry_roles for each row execute function public.module14_touch_updated_at();
create trigger framework_touch before update on public.industry_framework_versions for each row execute function public.module14_touch_updated_at();
create trigger competency_touch before update on public.industry_competencies for each row execute function public.module14_touch_updated_at();
create trigger skill_catalog_touch before update on public.industry_skill_catalog for each row execute function public.module14_touch_updated_at();
create trigger requirement_touch before update on public.industry_requirements for each row execute function public.module14_touch_updated_at();
create trigger preference_touch before update on public.notification_preferences for each row execute function public.module14_touch_updated_at();
create trigger announcement_touch before update on public.industry_announcements for each row execute function public.module14_touch_updated_at();

do $$ declare t text; begin foreach t in array array['industry_sectors','industry_job_families','industry_roles','industry_framework_versions','industry_competencies','industry_skill_catalog','industry_requirements','industry_requirement_skills','gap_analyses','gap_analysis_results','notification_preferences','notifications','industry_announcements'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
end loop; end $$;
create policy sector_read on public.industry_sectors for select to authenticated using(active or (select public.current_app_role())='admin');
create policy sector_admin on public.industry_sectors for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy family_read on public.industry_job_families for select to authenticated using(active or (select public.current_app_role())='admin');
create policy family_admin on public.industry_job_families for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy role_read on public.industry_roles for select to authenticated using(active or (select public.current_app_role())='admin');
create policy role_admin on public.industry_roles for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy framework_read on public.industry_framework_versions for select to authenticated using(status='Active' or (select public.current_app_role())='admin');
create policy framework_admin on public.industry_framework_versions for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy competency_read on public.industry_competencies for select to authenticated using(active or (select public.current_app_role())='admin');
create policy competency_admin on public.industry_competencies for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy skill_catalog_read on public.industry_skill_catalog for select to authenticated using(active or (select public.current_app_role())='admin');
create policy skill_catalog_admin on public.industry_skill_catalog for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy requirement_read on public.industry_requirements for select to authenticated using((active and exists(select 1 from public.industry_framework_versions v where v.id=version_id and v.status='Active')) or (select public.current_app_role())='admin');
create policy requirement_admin on public.industry_requirements for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy requirement_skill_read on public.industry_requirement_skills for select to authenticated using(exists(select 1 from public.industry_requirements r join public.industry_framework_versions v on v.id=r.version_id where r.id=requirement_id and v.status='Active') or (select public.current_app_role())='admin');
create policy requirement_skill_admin on public.industry_requirement_skills for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy gap_analysis_read on public.gap_analyses for select to authenticated using(learner_id=auth.uid() or public.is_assigned_mentor(learner_id) or (select public.current_app_role())='admin');
create policy gap_result_read on public.gap_analysis_results for select to authenticated using(exists(select 1 from public.gap_analyses g where g.id=analysis_id and (g.learner_id=auth.uid() or public.is_assigned_mentor(g.learner_id) or (select public.current_app_role())='admin')));
-- Calculated gap tables have read policies only; a SECURITY DEFINER RPC below creates snapshots.
create policy preference_self on public.notification_preferences for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy notification_read_self on public.notifications for select to authenticated using(recipient_id=auth.uid());
create policy notification_update_self on public.notifications for update to authenticated using(recipient_id=auth.uid()) with check(recipient_id=auth.uid());
revoke insert,delete on public.notifications from authenticated;
grant update(read_at,archived_at) on public.notifications to authenticated;
create policy announcement_admin on public.industry_announcements for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy announcement_target_read on public.industry_announcements for select to authenticated using(
 status='Published' and (expires_at is null or expires_at>now()) and (select public.current_app_role())=any(target_roles)
 and (target_institution_id is null or exists(select 1 from public.learner_profiles lp where lp.id=auth.uid() and lp.institution_id=target_institution_id)));

create or replace function public.validate_industry_role_family() returns trigger language plpgsql set search_path='' as $$
begin if new.family_id is not null and not exists(select 1 from public.industry_job_families f where f.id=new.family_id and f.sector_id=new.sector_id) then raise exception 'Job family must belong to selected sector'; end if; return new; end $$;
create trigger role_family_valid before insert or update on public.industry_roles for each row execute function public.validate_industry_role_family();
create or replace function public.require_draft_framework() returns trigger language plpgsql set search_path='' as $$
declare version_state text;
begin
 if tg_table_name='industry_requirements' then
  select status into version_state from public.industry_framework_versions where id=coalesce(new.version_id,old.version_id);
 else
  select v.status into version_state from public.industry_requirements r join public.industry_framework_versions v on v.id=r.version_id where r.id=coalesce(new.requirement_id,old.requirement_id);
 end if;
 if version_state is distinct from 'Draft' then raise exception 'Create a new Draft framework version before changing its requirements'; end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
create trigger requirement_draft_only before insert or update or delete on public.industry_requirements for each row execute function public.require_draft_framework();
create trigger mapping_draft_only before insert or update or delete on public.industry_requirement_skills for each row execute function public.require_draft_framework();

create or replace function public.run_industry_gap_analysis(target_role uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare
 learner uuid := (select auth.uid()); version_key uuid; role_label text; version_number integer; result_id uuid;
 req record; verified_rank integer; claimed_rank integer; required_rank integer; has_approved boolean; has_submission boolean;
 level_name text; verification text; evidence_label text; severity_label text; recommendation_text text;
 total_count integer := 0; mandatory_count integer := 0; met_count integer := 0; weighted_total numeric := 0; weighted_met numeric := 0;
begin
 if learner is null or (select public.current_app_role())<>'learner' then raise exception 'Learner access required'; end if;
 select v.id,r.title,v.version into version_key,role_label,version_number from public.industry_framework_versions v join public.industry_roles r on r.id=v.role_id and r.active join public.industry_sectors s on s.id=r.sector_id and s.active where v.role_id=target_role and v.status='Active';
 if version_key is null then raise exception 'No active framework version is available'; end if;
 select count(*),count(*) filter(where mandatory) into total_count,mandatory_count from public.industry_requirements where version_id=version_key and active;
 insert into public.gap_analyses(learner_id,version_id,role_title,framework_version,weighted_coverage,total_requirements,mandatory_requirements,met_requirements,summary,requirement_snapshot)
 values(learner,version_key,role_label,version_number,0,total_count,mandatory_count,0,'Analysis in progress',coalesce((select jsonb_agg(jsonb_build_object('requirement_id',r.id,'name',c.name,'description',c.description,'required_level',r.required_level,'weight',r.weight,'mandatory',r.mandatory,'evidence_required',r.evidence_required) order by c.name) from public.industry_requirements r join public.industry_competencies c on c.id=r.competency_id where r.version_id=version_key and r.active),'[]'::jsonb)) returning id into result_id;
 for req in select r.id,r.required_level,r.weight,r.mandatory,r.evidence_required,c.name,c.description from public.industry_requirements r join public.industry_competencies c on c.id=r.competency_id where r.version_id=version_key and r.active loop
  required_rank := case req.required_level when 'Beginner' then 1 when 'Intermediate' then 2 when 'Advanced' then 3 else 4 end;
  select max(case ls.verified_level when 'Beginner' then 1 when 'Intermediate' then 2 when 'Advanced' then 3 when 'Expert' then 4 end) filter(where ls.verification_status='Verified'),
         max(case ls.claimed_level when 'Beginner' then 1 when 'Intermediate' then 2 when 'Advanced' then 3 when 'Expert' then 4 end)
   into verified_rank,claimed_rank from public.industry_requirement_skills m join public.industry_skill_catalog cat on cat.id=m.skill_id join public.learner_skills ls on lower(trim(ls.name))=lower(trim(cat.name)) where m.requirement_id=req.id and ls.learner_id=learner and not ls.archived;
  select exists(select 1 from public.industry_requirement_skills m join public.industry_skill_catalog cat on cat.id=m.skill_id join public.learner_skills ls on lower(trim(ls.name))=lower(trim(cat.name)) join public.evidence e on e.skill_id=ls.id where m.requirement_id=req.id and e.learner_id=learner and e.status='Approved'),
         exists(select 1 from public.industry_requirement_skills m join public.industry_skill_catalog cat on cat.id=m.skill_id join public.learner_skills ls on lower(trim(ls.name))=lower(trim(cat.name)) join public.evidence e on e.skill_id=ls.id where m.requirement_id=req.id and e.learner_id=learner)
   into has_approved,has_submission;
  if verified_rank is not null then level_name := case verified_rank when 1 then 'Beginner' when 2 then 'Intermediate' when 3 then 'Advanced' else 'Expert' end; verification := 'Mentor verified';
  elsif claimed_rank is not null then level_name := case claimed_rank when 1 then 'Beginner' when 2 then 'Intermediate' when 3 then 'Advanced' else 'Expert' end; verification := 'Self-reported only';
  else level_name := null; verification := 'Missing'; end if;
  if has_approved then evidence_label := 'Approved evidence'; elsif has_submission then evidence_label := 'Evidence submitted, not approved'; elsif req.evidence_required then evidence_label := 'Required evidence missing'; else evidence_label := 'No approved evidence linked'; end if;
  if verified_rank is null and claimed_rank is null then severity_label := 'Missing Competency'; recommendation_text := 'Add a related skill and build evidence for this competency.';
  elsif verified_rank is null then severity_label := 'Awaiting Verification'; recommendation_text := 'Request mentor verification for the related self-reported skill.';
  elsif req.evidence_required and not has_approved then severity_label := 'Needs Evidence'; recommendation_text := 'Submit evidence linked to a related skill and request mentor review.';
  elsif verified_rank>=required_rank and verified_rank>required_rank then severity_label := 'Exceeds Requirement'; recommendation_text := 'Maintain this competency with current projects and approved evidence.';
  elsif verified_rank>=required_rank then severity_label := 'No Gap'; recommendation_text := 'Maintain this competency with current projects and approved evidence.';
  elsif required_rank-verified_rank=1 then severity_label := 'Low Gap'; recommendation_text := 'Develop the mapped skill to the required level, then request mentor verification.';
  elsif required_rank-verified_rank=2 then severity_label := 'Moderate Gap'; recommendation_text := 'Develop the mapped skill to the required level, then request mentor verification.';
  else severity_label := 'High Gap'; recommendation_text := 'Develop the mapped skill to the required level, then request mentor verification.'; end if;
  if verified_rank>=required_rank and (not req.evidence_required or has_approved) then met_count := met_count+1; weighted_met := weighted_met+req.weight; end if;
  weighted_total := weighted_total+req.weight;
  insert into public.gap_analysis_results(analysis_id,requirement_id,competency_name,competency_description,required_level,required_weight,mandatory,evidence_required,supported_level,verification_state,evidence_state,gap_levels,severity,recommendation)
  values(result_id,req.id,req.name,req.description,req.required_level,req.weight,req.mandatory,req.evidence_required,level_name,verification,evidence_label,case when verified_rank is null then null else greatest(required_rank-verified_rank,0)::smallint end,severity_label,recommendation_text);
 end loop;
 update public.gap_analyses set met_requirements=met_count,weighted_coverage=case when weighted_total=0 then 0 else round(weighted_met/weighted_total*100,2) end,
 summary=case when total_count=0 then 'This framework has no active requirements yet, so there is not enough information to assess alignment.' else format('%s of %s active requirements are currently supported by mentor-verified skills (%s%% weighted coverage). This is requirement coverage, not a hiring or certification decision.',met_count,total_count,case when weighted_total=0 then '0' else to_char(round(weighted_met/weighted_total*100,1),'FM990.0') end) end
 where id=result_id;
 return result_id;
end $$;
revoke all on function public.run_industry_gap_analysis(uuid) from public,anon;
grant execute on function public.run_industry_gap_analysis(uuid) to authenticated;

create or replace function public.module14_notify(target uuid, ntype text, ntitle text, nmessage text, etype text, eid uuid, route text, dedupe text, high boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare enabled boolean;
begin
 select case ntype when 'skill_review' then coalesce(p.skill_reviews,true) when 'skill_submitted' then coalesce(p.skill_reviews,true) when 'evidence_review' then coalesce(p.evidence_reviews,true) when 'evidence_submitted' then coalesce(p.evidence_reviews,true) when 'evaluation_published' then coalesce(p.evaluations,true) when 'gap_analysis' then coalesce(p.industry_updates,true) when 'project_comment' then coalesce(p.project_updates,true) when 'announcement' then coalesce(p.announcements,true) when 'industry_update' then coalesce(p.industry_updates,true) else true end into enabled
 from public.profiles u left join public.notification_preferences p on p.user_id=u.id where u.id=target and u.is_active;
 if coalesce(enabled,false) then insert into public.notifications(recipient_id,notification_type,title,message,entity_type,entity_id,destination,event_key,priority)
 values(target,ntype,ntitle,left(nmessage,1000),etype,eid,route,dedupe,case when high then 'high' else 'normal' end) on conflict(recipient_id,event_key) do nothing; end if;
end $$;
revoke all on function public.module14_notify(uuid,text,text,text,text,uuid,text,text,boolean) from public,anon,authenticated;

create or replace function public.notify_skill_review_event() returns trigger language plpgsql security definer set search_path='' as $$
declare learner uuid;
begin select learner_id into learner from public.learner_skills where id=new.skill_id; perform public.module14_notify(learner,'skill_review','Skill review: '||new.status,new.comment,'skill',new.skill_id,'/learner/skills','skill-review:'||new.id::text,false); return new; end $$;
create trigger notify_skill_review after insert on public.skill_reviews for each row execute function public.notify_skill_review_event();
create or replace function public.notify_skill_submitted() returns trigger language plpgsql security definer set search_path='' as $$
declare assignment record;
begin for assignment in select mentor_id from public.mentor_assignments where learner_id=new.learner_id and active loop
 perform public.module14_notify(assignment.mentor_id,'skill_submitted','Learner added a skill','An assigned learner added a skill to their profile.','skill',new.id,'/mentor/reviews','skill-submit:'||new.id::text||':'||assignment.mentor_id::text,false);
end loop; return new; end $$;
create trigger notify_skill_submit after insert on public.learner_skills for each row execute function public.notify_skill_submitted();
create or replace function public.notify_evidence_review_event() returns trigger language plpgsql security definer set search_path='' as $$
declare learner uuid;
begin select learner_id into learner from public.evidence where id=new.evidence_id; perform public.module14_notify(learner,'evidence_review','Evidence review: '||new.status,new.feedback,'evidence',new.evidence_id,'/learner/evidence','evidence-review:'||new.id::text,false); return new; end $$;
create trigger notify_evidence_review after insert on public.evidence_reviews for each row execute function public.notify_evidence_review_event();
create or replace function public.notify_evidence_submitted() returns trigger language plpgsql security definer set search_path='' as $$
declare assignment record;
begin for assignment in select mentor_id from public.mentor_assignments where learner_id=new.learner_id and active loop
 perform public.module14_notify(assignment.mentor_id,'evidence_submitted','New learner evidence','An assigned learner submitted evidence for review.','evidence',new.id,'/mentor/reviews','evidence-submit:'||new.id::text||':'||assignment.mentor_id::text,false);
end loop; return new; end $$;
create trigger notify_evidence_submit after insert on public.evidence for each row execute function public.notify_evidence_submitted();
create or replace function public.notify_evaluation_published() returns trigger language plpgsql security definer set search_path='' as $$
begin if new.status='Published' and (tg_op='INSERT' or old.status is distinct from 'Published') then perform public.module14_notify(new.learner_id,'evaluation_published','Mentor evaluation published','A mentor published an evaluation with rubric scores and feedback.','evaluation',new.id,'/learner/evaluations','evaluation-published:'||new.id::text,false); end if; return new; end $$;
create trigger notify_evaluation_publish after insert or update of status on public.evaluations for each row execute function public.notify_evaluation_published();
create or replace function public.notify_assignment_event() returns trigger language plpgsql security definer set search_path='' as $$
begin if tg_op='INSERT' or old.active is distinct from new.active then
 perform public.module14_notify(new.learner_id,'assignment',case when new.active then 'Mentor assigned' else 'Mentor assignment ended' end,'Your mentor assignment was updated.','assignment',new.id,'/learner/dashboard','assignment-learner:'||new.id::text||':'||new.active::text,false);
 perform public.module14_notify(new.mentor_id,'assignment',case when new.active then 'Learner assigned' else 'Learner assignment ended' end,'A learner assignment was updated.','assignment',new.id,'/mentor/learners','assignment-mentor:'||new.id::text||':'||new.active::text,false);
end if; return new; end $$;
create trigger notify_assignment after insert or update of active on public.mentor_assignments for each row execute function public.notify_assignment_event();
create or replace function public.notify_gap_analysis_event() returns trigger language plpgsql security definer set search_path='' as $$
begin perform public.module14_notify(new.learner_id,'gap_analysis','Industry gap analysis ready','Your saved competency comparison is ready to review.','gap_analysis',new.id,'/learner/gaps','gap-analysis:'||new.id::text,false); return new; end $$;
create trigger notify_gap_analysis after insert on public.gap_analyses for each row execute function public.notify_gap_analysis_event();
create or replace function public.notify_project_comment_event() returns trigger language plpgsql security definer set search_path='' as $$
declare learner uuid; assignment record;
begin select learner_id into learner from public.projects where id=new.project_id;
 if learner=new.author_id then for assignment in select mentor_id from public.mentor_assignments where learner_id=learner and active loop
  perform public.module14_notify(assignment.mentor_id,'project_comment','New project comment','An assigned learner added a project comment.','project',new.project_id,'/mentor/learners','project-comment:'||new.id::text||':'||assignment.mentor_id::text,false);
 end loop; else perform public.module14_notify(learner,'project_comment','Mentor project comment','Your mentor added a project comment.','project',new.project_id,'/learner/projects','project-comment:'||new.id::text||':'||learner::text,false); end if;
 return new; end $$;
create trigger notify_project_comment after insert on public.project_comments for each row execute function public.notify_project_comment_event();
create or replace function public.notify_announcement_publish() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient record;
begin if new.status='Published' and (tg_op='INSERT' or old.status is distinct from 'Published') then
 for recipient in select p.id from public.profiles p left join public.learner_profiles lp on lp.id=p.id where p.is_active and p.role=any(new.target_roles) and (new.target_institution_id is null or lp.institution_id=new.target_institution_id) loop
  perform public.module14_notify(recipient.id,'announcement',new.title,new.body,'announcement',new.id,'/notifications','announcement:'||new.id::text,false);
 end loop;
end if; return new; end $$;
create trigger notify_announcement after insert or update of status on public.industry_announcements for each row execute function public.notify_announcement_publish();
create or replace function public.notify_industry_version_active() returns trigger language plpgsql security definer set search_path='' as $$
declare learner record; role_label text; sector_label text;
begin
 if new.status='Active' and (tg_op='INSERT' or old.status is distinct from 'Active') then
  select r.title,s.name into role_label,sector_label from public.industry_roles r join public.industry_sectors s on s.id=r.sector_id where r.id=new.role_id;
  for learner in select p.id from public.profiles p join public.learner_profiles lp on lp.id=p.id where p.is_active and p.role='learner' and (role_label=any(lp.career_interests) or sector_label=any(lp.career_interests)) loop
   perform public.module14_notify(learner.id,'industry_update','Industry requirements updated',format('An active requirements framework for %s is available.',role_label),'industry_role',new.role_id,'/learner/industry','industry-version:'||new.id::text||':'||learner.id::text,false);
  end loop;
 end if; return new;
end $$;
create trigger notify_industry_version after insert or update of status on public.industry_framework_versions for each row execute function public.notify_industry_version_active();

commit;
