-- Backward-compatible fields used by Learner profile management.
alter table public.learner_profiles
  add column if not exists bio text,
  add column if not exists degree_program text,
  add column if not exists graduation_year integer,
  add column if not exists career_interests text[] not null default '{}',
  add column if not exists career_objective text;

alter table public.learner_profiles
  drop constraint if exists learner_profiles_graduation_year_check;
alter table public.learner_profiles
  add constraint learner_profiles_graduation_year_check
  check (graduation_year is null or graduation_year between 1950 and 2200);

grant update (bio, degree_program, graduation_year, career_interests, career_objective)
  on public.learner_profiles to authenticated;

-- Existing learner_self_update RLS and id/role checks remain authoritative.
-- Verification: confirm columns and grants exist; no user/session data is modified.
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema='public' and table_name='learner_profiles'
  and column_name in ('bio','degree_program','graduation_year','career_interests','career_objective')
order by column_name;

select grantee, privilege_type, column_name
from information_schema.column_privileges
where table_schema='public' and table_name='learner_profiles'
  and grantee='authenticated'
  and column_name in ('bio','degree_program','graduation_year','career_interests','career_objective')
order by column_name;
