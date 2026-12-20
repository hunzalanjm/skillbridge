-- Modules 15, 16 and 18: administrative workflows and verified institution structure.
-- Apply after 005_analytics_industry_gaps_notifications.sql. No user or institution data is seeded.
begin;

alter table public.institutions
  add column description text not null default '',
  add column contact_email text,
  add column contact_phone text,
  add column address text,
  add column city text,
  add column country text;
alter table public.institutions add constraint institutions_type_length check(length(institution_type) between 2 and 80);
create index institutions_active_name_idx on public.institutions(is_active,name);

create table public.institution_departments (
 id uuid primary key default gen_random_uuid(), institution_id uuid not null references public.institutions(id) on delete restrict,
 name text not null check(length(trim(name)) between 2 and 160), description text not null default '',
 is_active boolean not null default true, created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(institution_id,name), unique(id,institution_id)
);
create index institution_departments_institution_idx on public.institution_departments(institution_id,is_active,name);

create table public.institution_memberships (
 id uuid primary key default gen_random_uuid(), institution_id uuid not null references public.institutions(id) on delete restrict,
 user_id uuid not null references public.profiles(id) on delete cascade, department_id uuid,
 membership_role text not null check(membership_role in ('learner','mentor','coordinator')),
 status text not null default 'Pending' check(status in ('Pending','Active','Rejected','Ended')),
 verified_by uuid references public.profiles(id), verified_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(institution_id,user_id), foreign key(department_id,institution_id) references public.institution_departments(id,institution_id) on delete restrict,
 check((status='Active' and verified_by is not null and verified_at is not null) or status<>'Active')
);
create index institution_members_user_idx on public.institution_memberships(user_id,status);
create index institution_members_org_idx on public.institution_memberships(institution_id,status,membership_role);

create or replace function public.module16_touch_updated_at() returns trigger language plpgsql set search_path='' as $$ begin new.updated_at=now(); return new; end $$;
create trigger institution_department_touch before update on public.institution_departments for each row execute function public.module16_touch_updated_at();
create trigger institution_membership_touch before update on public.institution_memberships for each row execute function public.module16_touch_updated_at();
create or replace function public.validate_institution_membership() returns trigger language plpgsql set search_path='' as $$
declare account_role public.app_role; account_active boolean; institution_active boolean;
begin
 select role,is_active into account_role,account_active from public.profiles where id=new.user_id;
 select is_active into institution_active from public.institutions where id=new.institution_id;
 if account_role is null then raise exception 'Membership requires an active account'; end if;
 if (new.membership_role='learner' and account_role<>'learner') or (new.membership_role in ('mentor','coordinator') and account_role<>'mentor') then raise exception 'Membership role must match the account role'; end if;
 if new.status='Active' and (institution_active is distinct from true or account_active is distinct from true) then raise exception 'Active membership requires an active account and institution'; end if;
 if new.status='Active' then new.verified_at=coalesce(new.verified_at,now()); new.verified_by=coalesce(new.verified_by,(select auth.uid())); else new.verified_at=null; new.verified_by=null; end if;
 return new;
end $$;
create trigger institution_membership_validate before insert or update on public.institution_memberships for each row execute function public.validate_institution_membership();

-- Inactive relationships must remain closable after one of their accounts is disabled.
create or replace function public.validate_mentor_assignment() returns trigger language plpgsql set search_path='' as $$
begin
 if new.active and (not exists(select 1 from public.profiles where id=new.mentor_id and role='mentor' and is_active)
    or not exists(select 1 from public.profiles where id=new.learner_id and role='learner' and is_active)) then
  raise exception 'Active assignments require an active mentor and active learner';
 end if;
 return new;
end $$;

-- Give a mentor only the name and assignment timestamp needed by their own directory.
create or replace function public.mentor_assigned_learner_directory()
returns table(learner_id uuid,full_name text,assigned_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,p.full_name,a.created_at
 from public.mentor_assignments a join public.profiles p on p.id=a.learner_id
 where a.mentor_id=(select auth.uid()) and a.active and p.is_active
   and (select public.current_app_role())='mentor'
 order by a.created_at desc
$$;
revoke all on function public.mentor_assigned_learner_directory() from public,anon;
grant execute on function public.mentor_assigned_learner_directory() to authenticated;

-- Recheck role and active-account state at RLS time, including direct Supabase API access.
create or replace function public.is_assigned_mentor(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select (select public.current_app_role())='mentor' and exists(
  select 1 from public.mentor_assignments a
  join public.profiles mentor on mentor.id=a.mentor_id and mentor.is_active and mentor.role='mentor'
  join public.profiles learner on learner.id=a.learner_id and learner.is_active and learner.role='learner'
  where a.mentor_id=(select auth.uid()) and a.learner_id=target and a.active
 )
$$;
revoke all on function public.is_assigned_mentor(uuid) from public,anon;
grant execute on function public.is_assigned_mentor(uuid) to authenticated;

drop policy skill_access on public.learner_skills;
create policy skill_access on public.learner_skills for all to authenticated using(
 (learner_id=auth.uid() and (select public.current_app_role())='learner')
 or (not archived and public.is_assigned_mentor(learner_id)) or (select public.current_app_role())='admin'
) with check((learner_id=auth.uid() and (select public.current_app_role())='learner') or (select public.current_app_role())='admin');
drop policy project_access on public.projects;
create policy project_access on public.projects for all to authenticated using(
 (learner_id=auth.uid() and (select public.current_app_role())='learner') or public.is_assigned_mentor(learner_id) or (select public.current_app_role())='admin'
) with check((learner_id=auth.uid() and (select public.current_app_role())='learner') or (select public.current_app_role())='admin');
drop policy task_access on public.project_tasks;
create policy task_access on public.project_tasks for all to authenticated using(exists(
 select 1 from public.projects p where p.id=project_id and ((p.learner_id=auth.uid() and (select public.current_app_role())='learner') or public.is_assigned_mentor(p.learner_id) or (select public.current_app_role())='admin')
)) with check(exists(select 1 from public.projects p where p.id=project_id and ((p.learner_id=auth.uid() and (select public.current_app_role())='learner') or (select public.current_app_role())='admin')));
drop policy comment_access on public.project_comments;
create policy comment_access on public.project_comments for all to authenticated using(exists(
 select 1 from public.projects p where p.id=project_id and ((p.learner_id=auth.uid() and (select public.current_app_role())='learner') or public.is_assigned_mentor(p.learner_id) or (select public.current_app_role())='admin')
)) with check(author_id=auth.uid() and exists(select 1 from public.projects p where p.id=project_id and ((p.learner_id=auth.uid() and (select public.current_app_role())='learner') or public.is_assigned_mentor(p.learner_id) or (select public.current_app_role())='admin')));
drop policy evidence_access on public.evidence;
create policy evidence_access on public.evidence for all to authenticated using(
 (learner_id=auth.uid() and (select public.current_app_role())='learner') or public.is_assigned_mentor(learner_id) or (select public.current_app_role())='admin'
) with check((learner_id=auth.uid() and (select public.current_app_role())='learner') or (select public.current_app_role())='admin');
drop policy skill_review_access on public.skill_reviews;
create policy skill_review_access on public.skill_reviews for all to authenticated using(
 (mentor_id=auth.uid() and (select public.current_app_role())='mentor' and public.is_assigned_mentor((select learner_id from public.learner_skills where id=skill_id))) or (select public.current_app_role())='admin'
) with check((mentor_id=auth.uid() and (select public.current_app_role())='mentor' and public.is_assigned_mentor((select learner_id from public.learner_skills where id=skill_id))) or (select public.current_app_role())='admin');
drop policy skill_review_learner_read on public.skill_reviews;
create policy skill_review_learner_read on public.skill_reviews for select to authenticated using(
 (select public.current_app_role())='learner' and exists(select 1 from public.learner_skills s where s.id=skill_id and s.learner_id=auth.uid())
);
drop policy skill_review_assigned_history_read on public.skill_reviews;
create policy skill_review_assigned_history_read on public.skill_reviews for select to authenticated using(
 exists(select 1 from public.learner_skills s where s.id=skill_id and public.is_assigned_mentor(s.learner_id))
);
drop policy evidence_review_access on public.evidence_reviews;
create policy evidence_review_access on public.evidence_reviews for all to authenticated using(
 (mentor_id=auth.uid() and (select public.current_app_role())='mentor' and public.is_assigned_mentor((select learner_id from public.evidence where id=evidence_id))) or (select public.current_app_role())='admin'
) with check((mentor_id=auth.uid() and (select public.current_app_role())='mentor' and public.is_assigned_mentor((select learner_id from public.evidence where id=evidence_id))) or (select public.current_app_role())='admin');
drop policy evidence_review_learner_read on public.evidence_reviews;
create policy evidence_review_learner_read on public.evidence_reviews for select to authenticated using(
 (select public.current_app_role())='learner' and exists(select 1 from public.evidence e where e.id=evidence_id and e.learner_id=auth.uid())
);
drop policy evidence_review_assigned_history_read on public.evidence_reviews;
create policy evidence_review_assigned_history_read on public.evidence_reviews for select to authenticated using(
 exists(select 1 from public.evidence e where e.id=evidence_id and public.is_assigned_mentor(e.learner_id))
);
drop policy evaluation_access on public.evaluations;
create policy evaluation_access on public.evaluations for all to authenticated using(
 (mentor_id=auth.uid() and (select public.current_app_role())='mentor')
 or (learner_id=auth.uid() and status='Published' and (select public.current_app_role())='learner')
 or (status='Published' and public.is_assigned_mentor(learner_id)) or (select public.current_app_role())='admin'
) with check((mentor_id=auth.uid() and (select public.current_app_role())='mentor' and public.is_assigned_mentor(learner_id)) or (select public.current_app_role())='admin');
drop policy score_access on public.evaluation_scores;
create policy score_access on public.evaluation_scores for all to authenticated using(exists(
 select 1 from public.evaluations e where e.id=evaluation_id and ((e.mentor_id=auth.uid() and (select public.current_app_role())='mentor') or (e.learner_id=auth.uid() and e.status='Published' and (select public.current_app_role())='learner') or (e.status='Published' and public.is_assigned_mentor(e.learner_id)) or (select public.current_app_role())='admin')
)) with check(exists(select 1 from public.evaluations e where e.id=evaluation_id and ((e.mentor_id=auth.uid() and (select public.current_app_role())='mentor' and public.is_assigned_mentor(e.learner_id)) or (select public.current_app_role())='admin')));
drop policy evaluation_revision_read on public.evaluation_revisions;
create policy evaluation_revision_read on public.evaluation_revisions for select to authenticated using(exists(
 select 1 from public.evaluations e where e.id=evaluation_id and ((e.mentor_id=auth.uid() and (select public.current_app_role())='mentor') or (e.learner_id=auth.uid() and e.status='Published' and (select public.current_app_role())='learner') or (e.status='Published' and public.is_assigned_mentor(e.learner_id)) or (select public.current_app_role())='admin')
));

drop policy project_skill_read on public.project_skills;
create policy project_skill_read on public.project_skills for select to authenticated using(exists(
 select 1 from public.projects p where p.id=project_id and ((p.learner_id=auth.uid() and (select public.current_app_role())='learner') or public.is_assigned_mentor(p.learner_id) or (select public.current_app_role())='admin')
));
drop policy project_skill_write on public.project_skills;
create policy project_skill_write on public.project_skills for all to authenticated using(exists(
 select 1 from public.projects p where p.id=project_id and ((p.learner_id=auth.uid() and (select public.current_app_role())='learner') or (select public.current_app_role())='admin')
)) with check(exists(
 select 1 from public.projects p join public.learner_skills s on s.learner_id=p.learner_id where p.id=project_id and s.id=skill_id and ((p.learner_id=auth.uid() and (select public.current_app_role())='learner') or (select public.current_app_role())='admin')
));
drop policy gap_analysis_read on public.gap_analyses;
create policy gap_analysis_read on public.gap_analyses for select to authenticated using(
 (learner_id=auth.uid() and (select public.current_app_role())='learner') or public.is_assigned_mentor(learner_id) or (select public.current_app_role())='admin'
);
drop policy gap_result_read on public.gap_analysis_results;
create policy gap_result_read on public.gap_analysis_results for select to authenticated using(exists(
 select 1 from public.gap_analyses g where g.id=analysis_id and ((g.learner_id=auth.uid() and (select public.current_app_role())='learner') or public.is_assigned_mentor(g.learner_id) or (select public.current_app_role())='admin')
));
drop policy notification_read_self on public.notifications;
create policy notification_read_self on public.notifications for select to authenticated using(recipient_id=auth.uid() and (select public.current_app_role()) is not null);
drop policy notification_update_self on public.notifications;
create policy notification_update_self on public.notifications for update to authenticated using(recipient_id=auth.uid() and (select public.current_app_role()) is not null) with check(recipient_id=auth.uid() and (select public.current_app_role()) is not null);
drop policy preference_self on public.notification_preferences;
create policy preference_self on public.notification_preferences for all to authenticated using(user_id=auth.uid() and (select public.current_app_role()) is not null) with check(user_id=auth.uid() and (select public.current_app_role()) is not null);
drop policy avatar_owner_access on storage.objects;
create policy avatar_owner_access on storage.objects for all to authenticated using(
 bucket_id='avatars' and (((storage.foldername(name))[1]=(select auth.uid())::text and (select public.current_app_role()) is not null) or (select public.current_app_role())='admin')
) with check(bucket_id='avatars' and (((storage.foldername(name))[1]=(select auth.uid())::text and (select public.current_app_role()) is not null) or (select public.current_app_role())='admin'));

alter table public.institution_departments enable row level security;
alter table public.institution_memberships enable row level security;
grant select,insert,update,delete on public.institution_departments,public.institution_memberships to authenticated;
create policy institution_departments_read on public.institution_departments for select to authenticated using(is_active or (select public.current_app_role())='admin');
create policy institution_departments_admin on public.institution_departments for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');
create policy institution_membership_self_read on public.institution_memberships for select to authenticated using(user_id=auth.uid() or (select public.current_app_role())='admin');
create policy institution_membership_admin on public.institution_memberships for all to authenticated using((select public.current_app_role())='admin') with check((select public.current_app_role())='admin');

-- Institution-targeted announcements use verified active memberships, including mentors.
create or replace function public.notify_announcement_publish() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient record;
begin
 if new.status='Published' and (tg_op='INSERT' or old.status is distinct from 'Published') then
  for recipient in select p.id from public.profiles p
   where p.is_active and p.role=any(new.target_roles)
    and (new.target_institution_id is null or exists(select 1 from public.institution_memberships im where im.user_id=p.id and im.institution_id=new.target_institution_id and im.status='Active'))
  loop
   perform public.module14_notify(recipient.id,'announcement',new.title,new.body,'announcement',new.id,'/notifications','announcement:'||new.id::text,false);
  end loop;
 end if;
 return new;
end $$;

-- The RLS policy already grants Admin row access; this column grant enables only account status changes.
grant update(is_active) on public.profiles to authenticated;

create or replace function public.admin_set_account_active(target_user uuid, next_active boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if (select public.current_app_role()) is distinct from 'admin'::public.app_role then raise exception 'Admin access required'; end if;
 if target_user=(select auth.uid()) and not next_active then raise exception 'An administrator cannot deactivate their own account'; end if;
 update public.profiles set is_active=next_active where id=target_user;
 if not found then return false; end if;
 if not next_active then
  update public.mentor_assignments set active=false where active and (mentor_id=target_user or learner_id=target_user);
  update public.institution_memberships set status='Ended' where user_id=target_user and status='Active';
 end if;
 return true;
end $$;
revoke all on function public.admin_set_account_active(uuid,boolean) from public,anon;
grant execute on function public.admin_set_account_active(uuid,boolean) to authenticated;

commit;
