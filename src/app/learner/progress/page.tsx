import Link from "next/link";
import { DashboardShell, DashboardHeading, EmptyState } from "@/components/dashboard/dashboard-shell";
import { BarChart, MetricCards } from "@/components/analytics/bar-chart";
import { requireRole } from "@/lib/auth/permissions";

function monthBars(records: { created_at?: string | null; published_at?: string | null }[]) {
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const label = date.toLocaleString("en", { month: "short" });
    return { label, value: records.filter((r) => (r.created_at ?? r.published_at ?? "").startsWith(key)).length };
  });
}

export default async function LearnerProgressPage() {
  const { supabase, profile, user } = await requireRole("learner");
  const [skillsRes, projectsRes, evidenceRes, evaluationsRes, gapsRes] = await Promise.all([
    supabase.from("learner_skills").select("id,name,category,claimed_level,verified_level,verification_status,skill_reviews(status,created_at)").eq("learner_id", user.id).eq("archived", false),
    supabase.from("projects").select("id,title,status,actual_completion_date,project_tasks(id,status,due_date)").eq("learner_id", user.id),
    supabase.from("evidence").select("id,status,created_at,evidence_reviews(status,created_at)").eq("learner_id", user.id),
    supabase.from("evaluations").select("id,published_at,evaluation_scores(criterion,score)").eq("learner_id", user.id).eq("status", "Published").order("published_at", { ascending: false }),
    supabase.from("gap_analyses").select("id,role_title,weighted_coverage,created_at,summary").eq("learner_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const skills=skillsRes.data??[],projects=projectsRes.data??[],evidence=evidenceRes.data??[],evaluations=evaluationsRes.data??[];
  const tasks=projects.flatMap((p)=>p.project_tasks??[]);const today=new Date().toISOString().slice(0,10);
  const verified=skills.filter((s)=>s.verification_status==="Verified").length;
  const pendingSkills=skills.filter((s)=>s.verification_status==="Pending").length;
  const improve=skills.filter((s)=>s.verification_status==="Needs Improvement").length;
  const completedTasks=tasks.filter((t)=>t.status==="Completed").length;
  const overdue=tasks.filter((t)=>t.status!=="Completed"&&t.due_date&&t.due_date<today).length;
  const approved=evidence.filter((e)=>e.status==="Approved").length;
  const pendingEvidence=evidence.filter((e)=>["Pending","Under Review"].includes(e.status)).length;
  const revision=evidence.filter((e)=>["Rejected","Revision Requested"].includes(e.status)).length;
  const scoreValues=evaluations.flatMap((evaluation)=>evaluation.evaluation_scores??[]);
  const criteria=["Technical Knowledge","Practical Implementation","Problem Solving","Communication","Code Quality","Documentation","Professional Skills"];
  const average=(values:number[])=>values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length*100)/100:null;
  const scoreByCriterion=criteria.map((criterion)=>({label:criterion,value:average(scoreValues.filter((s)=>s.criterion===criterion).map((s)=>s.score)),max:5}));
  const categories=["Technical Skills","Soft Skills","Tools & Technologies","Domain Knowledge"].map((category)=>({label:category,value:skills.filter((s)=>s.category===category).length}));
  const levels=["Beginner","Intermediate","Advanced","Expert"].map((level)=>({label:level,value:skills.filter((s)=>s.claimed_level===level).length}));
  const statuses=["Verified","Pending","Needs Improvement","Not Verified"].map((status)=>({label:status,value:skills.filter((s)=>s.verification_status===status).length}));
  const completed=projects.filter((p)=>p.status==="Completed").length;
  const summary=[verified?`${verified} mentor-verified skill${verified===1?"":"s"} recorded`:"No skills have been mentor verified yet.",completed?`${completed} project${completed===1?" is":"s are"} marked complete`:`${projects.length} project${projects.length===1?" is":"s are"} currently tracked`,approved?`${approved} evidence submission${approved===1?"":"s"} approved`:"No evidence has been approved yet.",pendingSkills||pendingEvidence?`${pendingSkills+pendingEvidence} skill or evidence item${pendingSkills+pendingEvidence===1?"":"s"} awaiting review`:"No skill or evidence reviews are currently pending.",improve?`${improve} skill${improve===1?" needs":"s need"} improvement`:"No skills are currently marked for improvement."].filter(Boolean);
  return <DashboardShell role="learner" name={profile.full_name} email={profile.email} active="/learner/progress"><DashboardHeading kicker="MODULE 11 · PROGRESS" title="Your progress analytics" description="A current snapshot of your saved skills, work, evidence and published mentor evaluations. Self-reported skills remain separate from verified competencies." />
    {(skillsRes.error||projectsRes.error||evidenceRes.error||evaluationsRes.error)?<p role="alert">Some analytics records could not be loaded. Confirm migrations 003–005 are applied.</p>:null}
    <MetricCards items={[{label:"Skills",value:skills.length,note:`${verified} mentor verified · ${pendingSkills} pending`},{label:"Projects",value:projects.length,note:`${completed} completed · ${projects.filter((p)=>p.status==="In Progress").length} in progress`},{label:"Tasks",value:tasks.length,note:`${completedTasks} completed · ${tasks.length-completedTasks} open`},{label:"Overdue tasks",value:overdue},{label:"Evidence",value:evidence.length,note:`${approved} approved · ${pendingEvidence} pending · ${revision} revision/rejected`},{label:"Published evaluations",value:evaluations.length,note:`Average rubric score: ${average(scoreValues.map((s)=>s.score))??"—"}/5`}]}/>
    <div className="analytics-grid"><BarChart title="Skills by category" description="Counts include self-reported and mentor-reviewed skills; see verification breakdown." items={categories}/><BarChart title="Self-reported proficiency" description="Claimed levels are not mentor verification." items={levels}/><BarChart title="Verification status" description="Mentor review status for skills in your account." items={statuses}/><BarChart title="Evidence decisions" description="Current status counts from your submitted evidence." items={[{label:"Approved",value:approved},{label:"Pending / review",value:pendingEvidence},{label:"Rejected / revision",value:revision}]}/><BarChart title="Evaluation rubric averages" description="Published evaluations only. Scale is 1–5; missing scores are shown as a dash." items={scoreByCriterion}/><BarChart title="Recent evidence submissions" description="Counts by submission month from actual timestamps; this is not a trend before the records shown." items={monthBars(evidence)}/></div>
    <section className="dashboard-section-block"><h2>Project progress snapshot</h2>{projects.length?projects.map((project)=>{const list=project.project_tasks??[];const done=list.filter((task)=>task.status==="Completed").length;const pct=list.length?Math.round(done/list.length*100):0;return <article className="dashboard-info-card" key={project.id}><h3>{project.title}</h3><p>{project.status} · {done}/{list.length} tasks · {pct}% task completion</p><progress value={pct} max="100" aria-label={`${project.title}: ${pct}% task completion`}/></article>}):<EmptyState title="No project records" detail="Project analytics will appear when projects are saved."/>}</section>
    <section className="dashboard-section-block"><h2>Progress summary</h2><ul>{summary.map((line)=><li key={line}>{line}</li>)}</ul>{gapsRes.data&&<p>Latest industry gap analysis: <b>{gapsRes.data.role_title}</b> · {gapsRes.data.weighted_coverage}% weighted requirement coverage. <Link className="text-link" href="/learner/gaps">Review gap details →</Link></p>}<p>Skill review dates and evidence review dates are available in their histories. Task/project history is shown as a current snapshot because past status changes are not stored.</p><Link className="text-link" href="/learner/gaps">Compare with industry roles →</Link></section>
  </DashboardShell>;
}
