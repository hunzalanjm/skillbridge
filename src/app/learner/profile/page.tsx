import Link from "next/link";
import { ProfileAvatar, ProfileEditor } from "@/components/dashboard/profile-editor";
import { DashboardHeading, DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/auth/permissions";

export default async function LearnerProfilePage() {
  const { supabase, user, profile } = await requireRole("learner");
  const [{ data: learner }, { data: institutions }] = await Promise.all([
    supabase.from("learner_profiles").select("education_level,institution_id,department,enrollment_number,bio,degree_program,graduation_year,career_interests,career_objective").eq("id", user.id).maybeSingle(),
    supabase.from("institutions").select("id,name").eq("is_active", true).order("name"),
  ]);
  const avatar = profile.avatar_url ? await supabase.storage.from("avatars").createSignedUrl(profile.avatar_url, 60 * 60) : null;
  const values = {
    full_name: profile.full_name, email: profile.email, phone: profile.phone ?? "", education_level: learner?.education_level ?? "",
    institution_id: learner?.institution_id ?? "", department: learner?.department ?? "", enrollment_number: learner?.enrollment_number ?? "",
    bio: learner?.bio ?? "", degree_program: learner?.degree_program ?? "", graduation_year: learner?.graduation_year?.toString() ?? "",
    career_interests: learner?.career_interests?.join(", ") ?? "", career_objective: learner?.career_objective ?? "",
  };
  const percent = Math.round(([values.full_name, values.email, values.phone, profile.avatar_url, values.education_level, values.institution_id, values.department, values.degree_program, values.graduation_year, values.career_interests, values.bio, values.career_objective].filter(Boolean).length / 12) * 100);
  return <DashboardShell role="learner" name={profile.full_name} email={profile.email} active="/learner/profile">
    <DashboardHeading kicker="LEARNER PROFILE" title="Your profile" description="Manage the personal, academic, and career information you share with SkillBridge." />
    <section className="profile-summary-card"><ProfileAvatar role="learner" imageUrl={avatar?.data?.signedUrl ?? null} /><div><span className="dashboard-card-kicker">PROFILE COMPLETION</span><h2>{percent}% complete</h2><p>Complete the fields below to give a fuller picture of your experience and goals.</p><Link className="text-link" href="/learner/dashboard">Back to dashboard <span>→</span></Link></div></section>
    {!learner && <p className="profile-feedback is-error" role="status">Your learner profile could not be loaded. Confirm the foundation migration is installed and your account has an active learner profile.</p>}
    <section className="profile-editor-card"><div className="dashboard-section-title"><div><h2>Profile information</h2><p>Email address is display-only and remains managed by Supabase Auth.</p></div></div><ProfileEditor role="learner" values={values} institutions={institutions ?? []} imageUrl={avatar?.data?.signedUrl ?? null} /></section>
    <p className="profile-completion-note">Completion fields: name, email, phone, profile picture, education level, institution, department, degree or program, graduation year, career interests, bio, and career objective. Missing information lowers the percentage.</p>
  </DashboardShell>;
}
