import Link from "next/link";
import { DashboardHeading, DashboardShell, EmptyState } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/auth/permissions";

export default async function MentorDashboard() {
  const { supabase, user, profile } = await requireRole("mentor");
  const [{ data: mentor }, { data: assignments }] = await Promise.all([
    supabase.from("mentor_profiles").select("designation,organization,areas_of_expertise,years_of_experience,bio").eq("id", user.id).maybeSingle(),
    supabase.from("mentor_assignments").select("learner_id").eq("mentor_id", user.id).eq("active", true),
  ]);
  const ids = (assignments ?? []).map((row) => row.learner_id);
  const [{ data: skills }, { data: evidence }, { data: evaluations }] = ids.length ? await Promise.all([
    supabase.from("learner_skills").select("id,verification_status").in("learner_id", ids),
    supabase.from("evidence").select("id,status").in("learner_id", ids),
    supabase.from("evaluations").select("id,status").eq("mentor_id", user.id),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  return <DashboardShell role="mentor" name={profile.full_name} email={profile.email} active="/mentor/dashboard">
    <DashboardHeading kicker="MENTOR DASHBOARD" title={`Welcome, ${profile.full_name.split(" ")[0] || "Mentor"}`} description="Review competencies, practical evidence, project progress, and learner development." />
    <section className="dashboard-welcome-card mentor-welcome"><div><span className="dashboard-card-kicker">MENTOR PROFILE</span><h2>{mentor?.designation || "Add your designation"}</h2><p>{mentor?.organization || "Organization not provided"} · {mentor?.years_of_experience ?? "—"} years of experience</p><Link className="button button-orange" href="/mentor/profile">Manage your profile →</Link></div><div className="mentor-mark" aria-hidden="true">M</div></section>
    <section className="dashboard-cards-grid"><article className="dashboard-info-card"><h3>Assigned learners</h3><p>{assignments?.length ?? 0}</p><Link className="text-link" href="/mentor/learners">Open learners →</Link></article><article className="dashboard-info-card"><h3>Skills awaiting review</h3><p>{skills?.filter((skill) => skill.verification_status === "Pending" || skill.verification_status === "Needs Improvement").length ?? 0}</p><Link className="text-link" href="/mentor/reviews">Review skills →</Link></article><article className="dashboard-info-card"><h3>Evidence awaiting review</h3><p>{evidence?.filter((item) => ["Pending", "Under Review", "Revision Requested"].includes(item.status)).length ?? 0}</p><Link className="text-link" href="/mentor/reviews">Review evidence →</Link></article><article className="dashboard-info-card"><h3>Evaluation drafts</h3><p>{evaluations?.filter((item) => item.status === "Draft").length ?? 0}</p><Link className="text-link" href="/mentor/evaluations">Manage evaluations →</Link></article></section>
    {mentor?.areas_of_expertise?.length ? <section className="dashboard-section-block"><div className="dashboard-section-title"><div><h2>Areas of expertise</h2><p>Professional topics listed on your profile</p></div><Link className="text-link" href="/mentor/profile">Edit profile →</Link></div><div className="expertise-list expertise-large">{mentor.areas_of_expertise.map((item: string) => <span key={item}>{item}</span>)}</div></section> : <EmptyState title="Add your expertise" detail="List the areas where you can guide learners." href="/mentor/profile" action="Update profile" />}
  </DashboardShell>;
}
