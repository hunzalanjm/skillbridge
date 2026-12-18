# SkillBridge Supabase setup

This repository uses the foundation migration `migrations/001_skillbridge_foundation.sql` and profile migration `migrations/002_profile_management.sql`. The foundation creates the `app_role` enum; common profiles, institutions, learner profiles and mentor profiles; indexes and timestamp triggers; role helper and atomic Auth user trigger; RLS policies and column grants; and private avatar/evidence buckets and object policies. Migration 002 adds optional learner bio, degree/program, graduation year, career interests, and career objective fields with a year constraint and narrow column update grants. Review migrations and take a backup before applying to production. Migration 002 does not replace policies or modify existing profile data.

## Ordered setup

1. Create a Supabase project and wait until its database and Auth service are ready.
2. Copy `.env.example` to `.env.local`; fill `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the legacy anon key), and `NEXT_PUBLIC_SITE_URL`. Never place a service-role/secret key in a `NEXT_PUBLIC_` variable or browser code. Do not commit `.env.local`.
3. In Supabase Dashboard → SQL Editor, run `migrations/001_skillbridge_foundation.sql` as the project owner. This migration must run as one script so the Auth trigger, role profiles and security objects are installed together.
4. Run `verification/verify_schema.sql`. Confirm required table booleans are true, RLS is enabled for every application table, both buckets are private, trigger/function definitions exist, and the final role/profile consistency audit returns zero rows.
5. In Authentication → URL Configuration, set the Site URL to your origin (local development: `http://localhost:3000`). Add exact redirect URLs for `http://localhost:3000/auth/callback` and the deployed origin's `/auth/callback`.
6. In Authentication → Providers → Email, configure email confirmation and SMTP according to your deployment. The application expects confirmation before password login where confirmation is enabled. Use the same callback URL for signup/verification and recovery links.
7. Start the app with `npm run dev`, register learner and mentor accounts, and confirm `profiles` plus the correct one role-specific row appear. Test the role pages and logout as separate users.

## Schema and authorization

For the profile management milestone, run `migrations/002_profile_management.sql` in Supabase SQL Editor after the foundation migration, then run `verification/verify_schema.sql`. The profile editor reports a save error if migration 002 has not been applied.

Supabase `auth.users` remains the sole credential store. `handle_new_user()` validates the public role and required role metadata; within the Auth insert transaction it creates exactly one common profile and one matching learner or mentor profile. Unsupported roles, missing fields, or invalid experience reject signup atomically. Institution names from public signup are not auto-created or attached; association stays nullable until an authorized institution match is implemented.

`current_app_role()` is a stable SECURITY DEFINER helper with an empty search path and only authenticated execute permission. Its table owner reads the profile role without causing recursive RLS. Profiles are self-readable; authenticated users have column-limited profile update grants for name, phone, and avatar only. Role, active state, id, and email are not user-updatable. Learner and mentor data is scoped to its corresponding role and own UUID; admin policies use the database role helper. Active institutions are readable to authenticated users; management is admin-only. Evidence and avatars are private and each user's object path must begin with their auth UUID. Storage file type and size restrictions are set on buckets.

There is intentionally no general mentor cross-user review policy yet; that requires a future explicit relationship/assignment model. Do not broaden these policies to enable mentor access until that model exists.

## Secure Admin provisioning

Admin is not a public signup role. First create the intended operator account through Supabase Auth or the app's public learner/mentor flow, then verify the exact UUID and email from the Auth Users dashboard. For the initial trusted operator, run this manually in SQL Editor as project owner after replacing the UUID with the verified value:

```sql
begin;
update public.profiles
set role = 'admin'
where id = 'REPLACE-WITH-VERIFIED-AUTH-USER-UUID'
  and exists (select 1 from auth.users u where u.id = 'REPLACE-WITH-VERIFIED-AUTH-USER-UUID');
-- Check exactly one row was updated before committing.
select id,email,role,is_active from public.profiles
where id = 'REPLACE-WITH-VERIFIED-AUTH-USER-UUID';
commit;
```

Run only as the trusted database owner, verify the affected row and keep the UUID explicit. Never expose database owner credentials or a service-role key to a client. Admins use the common profile only. Admin role changes are an operator action, not a public endpoint.

## Verification and manual RLS testing

Run `verification/verify_schema.sql` as owner for catalog inspection. Then use separate learner, mentor, and admin sessions in the application and Supabase API/SQL testing tools. Verify own-row reads; attempt cross-user profile reads/writes; attempt role and `is_active` updates; attempt learner/mentor table crossover; attempt inactive institution reads; test admin-only institution writes; and attempt storage reads, uploads, updates, and deletes using another user's UUID folder. Expected unauthorized operations are denied. The service-role key bypasses RLS and must not be used for these user-context tests.

Auth smoke tests: learner signup/login and learner-only page; mentor signup/login and mentor-only page; admin provisioning/login and admin-only page; logout then revisit protected pages; invalid credentials; duplicate email; unverified email; recovery email, callback, expired recovery session, and password update. Confirm the role-specific profile and common profile are transactionally created. Live tests require a configured Supabase project and are not performed by this repository setup.

## Forward-only changes

If migration 001 was already executed and needs correction, do not drop or recreate tables. Prepare and review a new numbered migration containing only `CREATE OR REPLACE FUNCTION`, explicit policy/trigger replacement, grants, and safe `ALTER` statements. Back up before applying it and rerun the verification SQL afterward. The initial migration is intended for a fresh project; rerunning it on a database created by an earlier version may leave old policy names, so inspect `pg_policies` and remove obsolete permissive policies in a forward migration.
