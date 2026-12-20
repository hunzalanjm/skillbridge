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

For profile management and Modules 7–10, run migrations in this order: `001_skillbridge_foundation.sql`, `002_profile_management.sql`, `003_progress_modules.sql`, and `004_modules_7_10_hardening.sql`. Migration 003 creates the initial module schema; migration 004 adds missing fields, relationship validation, published evaluation revision snapshots, and assigned mentor access to private evidence files. Do not run 004 until 003 has succeeded.

Modules 11–14 are provided by `migrations/005_analytics_industry_gaps_notifications.sql`. Apply it only after migrations 001–004 have succeeded. Migration 005 is transactional and intended to run once; it creates Admin-managed industry framework tables and versioned requirement snapshots, learner gap analysis snapshots, notification preferences/inbox, announcements, RLS policies, and event triggers. It does not seed sample industry data. An Admin must create the sectors, roles, canonical skill names, and requirements before learners can run gap analysis. The canonical skill catalog matches learner skill names case-insensitively after trimming; mismatched names do not count as mapped competencies. Only rows explicitly marked `Verified` and their `verified_level` contribute to supported proficiency; self-reported claims remain visible as unverified. Approved evidence is required only for requirements configured with that condition. Weighted coverage means the share of requirement weights met by verified proficiency (and approved evidence where required); it is explicitly not job readiness, hiring likelihood, or certification.

After migration 005, run `verification/verify_modules_11_14.sql` as database owner. Review the returned table/RLS/index/function/trigger inventory and confirm that all expected tables have RLS, the gap-analysis RPC is authenticated-only, and notifications and framework tables have the expected policies. Migration application is not inferred from the presence of the SQL file. Do not apply it to production without your normal migration review and backup. No new storage bucket, external service, secret, or Realtime configuration is required. Notifications are generated transactionally by database triggers and delivered in-app; preference settings control optional categories, while failed notification insertion rolls back its triggering transaction.

For later authenticated verification, create a learner, a mentor, and a provisioned Admin; have the trusted operator create an active mentor assignment; then create framework data as Admin, including catalog entries that exactly match selected learner skill names. Activate a framework version and run a gap analysis as the learner. Confirm the learner can read only their own snapshots, the assigned mentor can read the learner snapshots, and an unrelated mentor cannot. Submit and review skills/evidence, publish an evaluation, add project comments from both assigned parties, and publish announcements with role/institution filters; confirm notifications reach the intended users, deduplicate per event, respect preferences, and cannot be read/updated by another user. Edit only Draft framework requirements and create a new version for changes after activation. Check narrow and wide viewport layouts in a browser during the later combined test phase.

Modules 15–18 add `migrations/006_admin_institutions_readiness.sql`. The complete exact execution order is **001_skillbridge_foundation.sql → 002_profile_management.sql → 003_progress_modules.sql → 004_modules_7_10_hardening.sql → 005_analytics_industry_gaps_notifications.sql → 006_admin_institutions_readiness.sql**. Apply each sequentially as the trusted database owner only after reviewing the file and confirming its prerequisites; the application status of 002 and all later migrations is not established by their presence in Git. Migration 006 extends institution contact/location fields, creates departments and Admin-verified membership records, adds same-institution department foreign keys and membership role validation, and exposes a narrowly scoped account activation RPC. Deactivation also ends active mentor assignments and institution memberships, so a later reactivation requires explicit reassignment and membership approval. Migration 006 tightens active-role checks on private learner/project/evidence/evaluation RLS paths and lets assigned mentors read published evaluations and rubric scores. It does not grant institution members access to private learner data. Admin-verified memberships are separate from the learner profile institution field; institution reports use verified membership IDs. Check `verification/verify_modules_15_18.sql` after application.

The report center exports UTF-8 CSV that spreadsheet tools can open. Values are quoted and spreadsheet formula prefixes are escaped. Exports require a valid signed-in account and are limited by role/RLS; each file is capped at 5,000 rows. PDF output uses the browser print dialog (“Save as PDF”), not a server PDF renderer. XLSX is not configured. Admin institution reports are platform-admin-only because no institution-administrator app role exists. No new environment variables or external providers are required.

For Modules 15–18, run the local unit checks with `npm run test:unit`, and run TypeScript, lint, and build checks with `npm run typecheck`, `npm run lint`, and `npm run build`. The unit suite covers CSV escaping and formula injection only; it does not replace authenticated integration, RLS, storage, or browser tests. For live security verification, create separate learner, assigned mentor, unrelated mentor, and Admin sessions; verify directory and report routes reject non-Admins, exports return only self/assigned/admin-authorized rows, account activation is Admin-only, deactivating an account removes application access, cross-institution private reads fail, and evidence signed URLs are short lived. Run institution membership cross-role/cross-department attempts against the migration validation trigger. Do not use service-role sessions to validate RLS.

The `mentor_assignments` table has no public create path. A trusted operator must create an assignment after verifying both profile roles, for example:

```sql
insert into public.mentor_assignments (mentor_id, learner_id)
select m.id, l.id from public.profiles m, public.profiles l
where m.id = 'VERIFIED-MENTOR-UUID' and m.role = 'mentor' and m.is_active
  and l.id = 'VERIFIED-LEARNER-UUID' and l.role = 'learner' and l.is_active;
```

Check that exactly one row was inserted. Never grant assignment table writes to ordinary users. Run `verification/verify_modules_7_10.sql` as database owner after migrations.

Supabase `auth.users` remains the sole credential store. `handle_new_user()` validates the public role and required role metadata; within the Auth insert transaction it creates exactly one common profile and one matching learner or mentor profile. Unsupported roles, missing fields, or invalid experience reject signup atomically. Institution names from public signup are not auto-created or attached; association stays nullable until an authorized institution match is implemented.

`current_app_role()` is a stable SECURITY DEFINER helper with an empty search path and only authenticated execute permission. Its table owner reads the profile role without causing recursive RLS. Profiles are self-readable; authenticated users have column-limited profile update grants for name, phone, and avatar only. Role, active state, id, and email are not user-updatable. Learner and mentor data is scoped to its corresponding role and own UUID; admin policies use the database role helper. Active institutions are readable to authenticated users; management is admin-only. Evidence and avatars are private and each user's object path must begin with their auth UUID. Storage file type and size restrictions are set on buckets.

Mentor access is limited by the explicit `mentor_assignments` relationship created in migration 003. Migration 004 adds assigned mentor read access for private evidence objects. Ordinary users cannot create or change assignments; an operator provisions them after role checks.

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
