import Link from "next/link";
import { ProfileAvatar, ProfileEditor } from "@/components/dashboard/profile-editor";
import { DashboardHeading, DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/auth/permissions";

export default async function MentorProfilePage() {
  const { supabase, user, profile } = await requireRole("mentor");
  const { data: mentor } = await supabase.from("mentor_profiles").select("designation,organization,areas_of_expertise,years_of_experience,bio").eq("id", user.id).maybeSingle();
  const avatar = profile.avatar_url ? await supabase.storage.from("avatars").createSignedUrl(profile.avatar_url, 60 * 60) : null;
  const values = { full_name: profile.full_name, email: profile.email, phone: profile.phone ?? "", designation: mentor?.designation ?? "", organization: mentor?.organization ?? "", areas_of_expertise: mentor?.areas_of_expertise?.join(", ") ?? "", years_of_experience: mentor?.years_of_experience?.toString() ?? "0", bio: mentor?.bio ?? "" };
  return <DashboardShell role="mentor" name={profile.full_name} email={profile.email} active="/mentor/profile">
    <DashboardHeading kicker="MENTOR PROFILE" title="Your professional profile" description="Keep your experience and areas of expertise current for the SkillBridge community." />
    <section className="profile-summary-card"><ProfileAvatar role="mentor" imageUrl={avatar?.data?.signedUrl ?? null} /><div><span className="dashboard-card-kicker">PROFESSIONAL PROFILE</span><h2>{values.designation || "Add your designation"}</h2><p>{values.organization || "Organization not provided"}</p><Link className="text-link" href="/mentor/dashboard">Back to dashboard <span>→</span></Link></div></section>
    {!mentor && <p className="profile-feedback is-error" role="status">Your mentor profile could not be loaded. Confirm the foundation migration is installed and your account has an active mentor profile.</p>}
    <section className="profile-editor-card"><div className="dashboard-section-title"><div><h2>Personal and professional information</h2><p>Your role, account status, and email remain protected.</p></div></div><ProfileEditor role="mentor" values={values} imageUrl={avatar?.data?.signedUrl ?? null} /></section>
  </DashboardShell>;
}
