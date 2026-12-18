import Link from "next/link";
import { DashboardHeading, DashboardShell, EmptyState } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/auth/permissions";

export default async function MentorDashboard() {
  const { supabase, user, profile } = await requireRole("mentor");
  const { data: mentor } = await supabase.from("mentor_profiles").select("designation,organization,areas_of_expertise,years_of_experience,bio").eq("id", user.id).maybeSingle();
  const expertise = (mentor?.areas_of_expertise ?? []) as string[];
  return <DashboardShell role="mentor" name={profile.full_name} email={profile.email} active="/mentor/dashboard">
    <DashboardHeading kicker="MENTOR DASHBOARD" title={`Welcome, ${profile.full_name.split(" ")[0] || "Mentor"}`} description="Your professional profile and mentoring workspace, together in one place." />
    <section className="dashboard-welcome-card mentor-welcome"><div><span className="dashboard-card-kicker">MENTOR PROFILE</span><h2>{mentor?.designation || "Add your designation"}</h2><p>{mentor?.organization || "Organization not provided"} · {mentor?.years_of_experience ?? "—"} years of experience</p><Link className="button button-orange" href="/mentor/profile">Manage your profile <span>→</span></Link></div><div className="mentor-mark" aria-hidden="true">M</div></section>
    <section className="dashboard-section-block"><div className="dashboard-section-title"><div><h2>Areas of expertise</h2><p>Professional topics listed on your profile</p></div><Link className="text-link" href="/mentor/profile">Edit profile <span>→</span></Link></div>{expertise.length ? <div className="expertise-list expertise-large">{expertise.map((item: string) => <span key={item}>{item}</span>)}</div> : <EmptyState title="Add your expertise" detail="List the areas where you can guide learners." href="/mentor/profile" action="Update profile" />}</section>
    <section className="dashboard-section-block" id="learners"><div className="dashboard-section-title"><div><h2>Assigned learners</h2><p>Your mentoring relationships</p></div></div><EmptyState title="No learners assigned yet" detail="Learner assignment will be available in a later module." /></section>
    <section className="dashboard-section-block" id="evaluations"><div className="dashboard-section-title"><div><h2>Pending evaluations</h2><p>Reviews waiting for your input</p></div></div><EmptyState title="No evaluations yet" detail="Evaluation tools will be available in a later module." /></section>
    <section className="dashboard-section-block" id="activity"><div className="dashboard-section-title"><div><h2>Recent mentoring activity</h2><p>Your latest workspace updates</p></div></div><EmptyState title="No activity yet" detail="Mentoring activity will appear here when assignments and evaluations are available." /></section>
  </DashboardShell>;
}
