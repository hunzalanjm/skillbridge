import Link from "next/link";
import type { CSSProperties } from "react";
import { DashboardHeading, DashboardShell, EmptyState } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/auth/permissions";

export default async function LearnerDashboard() {
  const { supabase, user, profile } = await requireRole("learner");
  const [{ data: learner }, { data: institutions }] = await Promise.all([
    supabase.from("learner_profiles").select("education_level,institution_id,department,degree_program,graduation_year,career_interests,bio,career_objective").eq("id", user.id).maybeSingle(),
    supabase.from("institutions").select("id,name").eq("is_active", true).order("name"),
  ]);
  const institution = learner?.institution_id ? institutions?.find((row) => row.id === learner.institution_id)?.name : null;
  const interests = (learner?.career_interests ?? []) as string[];
  const complete = [profile.full_name, profile.email, profile.phone, profile.avatar_url, learner?.education_level, institution, learner?.department, learner?.degree_program, learner?.graduation_year, interests.length, learner?.bio, learner?.career_objective].filter(Boolean).length;
  const percent = Math.round((complete / 12) * 100);
  return <DashboardShell role="learner" name={profile.full_name} email={profile.email} active="/learner/dashboard">
    <DashboardHeading kicker="LEARNER DASHBOARD" title={`Welcome, ${profile.full_name.split(" ")[0] || "Learner"}`} description="Keep your profile current and make your practical progress visible." />
    <section className="dashboard-welcome-card"><div><span className="dashboard-card-kicker">YOUR PROFILE</span><h2>{percent}% complete</h2><p>Complete more of your profile so mentors can understand your goals and background.</p><Link className="button button-orange" href="/learner/profile">Continue your profile <span>→</span></Link></div><div className="completion-meter" role="img" aria-label={`Profile ${percent}% complete`}><div style={{ "--completion": `${percent}%` } as CSSProperties}><b>{percent}%</b></div></div></section>
    <section className="dashboard-section-block"><div className="dashboard-section-title"><div><h2>Your learning overview</h2><p>Information saved in your profile</p></div><Link className="text-link" href="/learner/profile">Edit profile <span>→</span></Link></div><div className="dashboard-cards-grid">
      <article className="dashboard-info-card"><span className="dashboard-card-icon">◎</span><h3>Education</h3><p>{learner?.education_level || "Add your education level"}</p><small>{institution || "Institution not selected"}{learner?.department ? ` · ${learner.department}` : ""}</small></article>
      <article className="dashboard-info-card" id="skills"><span className="dashboard-card-icon">◇</span><h3>Career interests</h3>{interests.length ? <div className="expertise-list">{interests.map((item: string) => <span key={item}>{item}</span>)}</div> : <p>Add interests to describe where you want to grow.</p>}</article>
      <article className="dashboard-info-card" id="projects"><span className="dashboard-card-icon">▦</span><h3>Projects</h3><p>Project tracking will appear here when that module is available.</p></article>
    </div></section>
    <section className="dashboard-section-block" id="activity"><div className="dashboard-section-title"><div><h2>Recent activity</h2><p>Your latest learning updates</p></div></div><EmptyState title="No activity yet" detail="Activity will appear here when project and evidence modules are available." /></section>
    <section className="dashboard-section-block"><div className="dashboard-section-title"><div><h2>Profile checklist</h2><p>Fields included in your completion score</p></div></div><div className="checklist-card"><span>{percent}%</span><p>Profile completion is calculated from name, email, phone, picture, education level, institution, department, degree program, graduation year, career interests, bio, and career objective.</p><Link className="text-link" href="/learner/profile">Review missing details <span>→</span></Link></div></section>
  </DashboardShell>;
}
