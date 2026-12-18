import { DashboardHeading, DashboardShell, EmptyState } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/auth/permissions";

export default async function AdminDashboard() {
  const { supabase, profile } = await requireRole("admin");
  const [learners, mentors, institutions] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "learner"),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "mentor"),
    supabase.from("institutions").select("id", { count: "exact", head: true }),
  ]);
  const available = (result: { count: number | null; error: { message: string } | null }) => result.error ? null : result.count;
  const learnerCount = available(learners); const mentorCount = available(mentors); const institutionCount = available(institutions);
  return <DashboardShell role="admin" name={profile.full_name || "Admin"} email={profile.email} active="/admin/dashboard">
    <DashboardHeading kicker="PLATFORM ADMINISTRATION" title={`Welcome, ${profile.full_name.split(" ")[0] || "Admin"}`} description="Review platform directory totals and open the administration areas." />
    <section className="admin-confirmation"><span className="admin-confirmation-mark">✓</span><div><b>Administrator access confirmed</b><p>Signed in as {profile.email}. This view is restricted to active database-backed admin profiles.</p></div></section>
    <section className="dashboard-section-block"><div className="dashboard-section-title"><div><h2>Platform overview</h2><p>Live totals from the authorized database view</p></div></div><div className="dashboard-cards-grid admin-stats">
      <article className="dashboard-info-card"><span className="dashboard-card-icon">♙</span><h3>Total learners</h3><strong className="admin-stat-value">{learnerCount ?? "Unavailable"}</strong><small>{learnerCount === null ? "Could not retrieve this count" : "Database profile records"}</small></article>
      <article className="dashboard-info-card"><span className="dashboard-card-icon">♧</span><h3>Total mentors</h3><strong className="admin-stat-value">{mentorCount ?? "Unavailable"}</strong><small>{mentorCount === null ? "Could not retrieve this count" : "Database profile records"}</small></article>
      <article className="dashboard-info-card"><span className="dashboard-card-icon">⌂</span><h3>Total institutions</h3><strong className="admin-stat-value">{institutionCount ?? "Unavailable"}</strong><small>{institutionCount === null ? "Could not retrieve this count" : "Institution records"}</small></article>
    </div></section>
    <section className="dashboard-section-block" id="users"><div className="dashboard-section-title"><div><h2>User management</h2><p>Directory tools are not part of this milestone</p></div></div><EmptyState title="User management is not available yet" detail="This entry is ready for a future administration module. No user records or activity are fabricated here." /></section>
    <section className="dashboard-section-block" id="institutions"><div className="dashboard-section-title"><div><h2>Institution management</h2><p>Directory tools are not part of this milestone</p></div></div><EmptyState title="Institution management is not available yet" detail="Existing institutions are counted above. Management workflows will be added in a later module." /></section>
    <section className="dashboard-section-block" id="activity"><div className="dashboard-section-title"><div><h2>Platform activity</h2><p>Recent administrative events</p></div></div><EmptyState title="No activity feed available" detail="The project does not yet store an administrative activity feed." /></section>
  </DashboardShell>;
}
