# SkillBridge production readiness checklist

This checklist prepares the later deployment phase. No production database or hosting changes are performed by this document.

## Local code checks

- `npm run test:unit` (CSV quoting and formula-injection handling only)
- `npm run typecheck`
- `npm run lint`
- `npm run build`
- Review generated bundle and route behavior with authenticated user sessions.

## Supabase database

1. Confirm the target project and take the deployment team's normal backup/snapshot.
2. Inspect the database migration history and independently confirm whether migrations 001–005 ran. Do not infer this from repository files.
3. Review and run in order: `001_skillbridge_foundation.sql`, `002_profile_management.sql`, `003_progress_modules.sql`, `004_modules_7_10_hardening.sql`, `005_analytics_industry_gaps_notifications.sql`, `006_admin_institutions_readiness.sql`. Skip only files confirmed as already applied to that exact database; never rerun non-idempotent module migrations.
4. Run `database/verification/verify_schema.sql`, `verify_modules_7_10.sql`, `verify_modules_11_14.sql`, and `verify_modules_15_18.sql` as database owner. Review RLS, triggers, policies, bucket privacy, and function privileges.
5. Test learner, assigned mentor, unrelated mentor, and Admin sessions separately. Do not use service-role credentials for RLS tests.
6. Confirm existing `avatars` and `learner-evidence` buckets are private and match the configured MIME/size limits. Test owner, assigned-mentor evidence-read, and unrelated-user denial.
7. Provision the first Admin through the trusted operator procedure in `database/README.md`; never expose an Admin public signup option.

## Hosting and secrets

- Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`), and `NEXT_PUBLIC_SITE_URL` in the hosting secret store.
- Never add a service-role key to a `NEXT_PUBLIC_` variable or browser environment.
- Configure Supabase Auth Site URL and exact production callback/redirect URLs.
- Configure production email confirmation and recovery delivery with the chosen provider.
- Require HTTPS and confirm response security headers through the deployed origin.
- Keep `.env.local` and generated exports out of source control and public storage.
- Configure platform logging/alerts outside the application; no external monitoring provider is currently integrated.

## Manual release checks

- Complete the full role, institution, report, file, notification, and gap-analysis acceptance plan in the separate testing phase.
- Verify report CSVs with actual role-specific sessions, including empty results, large results, date filters, and spreadsheet formula-like text.
- Confirm all breakpoints and keyboard/screen-reader flows in a real browser.
- Review data retention, backup, and incident-response procedures with the project owner.
- Perform production deployment only after the explicit deployment authorization step.
