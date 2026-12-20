import Link from "next/link";
import { DashboardShell, DashboardHeading, EmptyState } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/auth/permissions";
import { addProjectComment } from "@/lib/industry/actions";

export default async function AssignedLearnersPage() {
  const { supabase, profile, user } = await requireRole("mentor");
  const { data: assignments, error } = await supabase.from("mentor_assignments").select("learner_id,created_at").eq("mentor_id", user.id).eq("active", true).order("created_at", { ascending: false });
  const ids = (assignments ?? []).map((assignment) => assignment.learner_id); const {data:directory}=await supabase.rpc("mentor_assigned_learner_directory"); const learnerName=(id:string)=>directory?.find((entry:{learner_id:string;full_name:string})=>entry.learner_id===id)?.full_name??`Learner ${id}`;
  const [skillsResult, projectsResult, evidenceResult] = ids.length ? await Promise.all([
    supabase.from("learner_skills").select("learner_id,verification_status").eq("archived", false).in("learner_id", ids),
    supabase.from("projects").select("id,learner_id,title,description,status,technologies,project_tasks(title,status,priority,due_date),project_comments(id,author_id,body,created_at)").in("learner_id", ids),
    supabase.from("evidence").select("learner_id,status").in("learner_id", ids),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  return <DashboardShell role="mentor" name={profile.full_name} email={profile.email} active="/mentor/learners">
    <DashboardHeading kicker="MENTOR WORKSPACE" title="Assigned learners" description="Learner records shown here are restricted by active assignment relationships." />
    {error && <p role="alert">Assignments could not be loaded.</p>}
    {assignments?.length ? assignments.map((assignment) => {
      const projects = projectsResult.data?.filter((project) => project.learner_id === assignment.learner_id) ?? [];
      return <article className="dashboard-info-card" key={assignment.learner_id}><h2>{learnerName(assignment.learner_id)}</h2><p>Assigned {new Date(assignment.created_at).toLocaleDateString()}</p>
        <p>{skillsResult.data?.filter((skill) => skill.learner_id === assignment.learner_id).length ?? 0} skills · {projects.length} projects · {evidenceResult.data?.filter((item) => item.learner_id === assignment.learner_id).length ?? 0} evidence records</p>
        <p>{skillsResult.data?.filter((skill) => skill.learner_id === assignment.learner_id && skill.verification_status === "Pending").length ?? 0} skills awaiting review · {evidenceResult.data?.filter((item) => item.learner_id === assignment.learner_id && ["Pending", "Under Review", "Revision Requested"].includes(item.status)).length ?? 0} evidence awaiting review</p>
        {projects.map((project) => { const tasks = project.project_tasks ?? []; const completed = tasks.filter((task: { status: string }) => task.status === "Completed").length; const percent = tasks.length ? Math.round(completed / tasks.length * 100) : 0; return <section key={project.id}><h3>{project.title} · {project.status} · {percent}% task completion</h3><p>{project.description}</p><p>Technologies: {project.technologies?.join(", ") || "Not listed"} · {completed}/{tasks.length} tasks completed</p><ul>{tasks.map((task: { title: string; status: string; priority: string; due_date: string | null }, index: number) => <li key={`${project.id}-${index}`}>{task.title} · {task.status} · {task.priority}{task.due_date ? ` · Due ${task.due_date}` : ""}</li>)}</ul>{project.project_comments?.map((comment: { id: string; author_id: string; body: string; created_at: string }) => <p key={comment.id}><b>{comment.author_id === user.id ? "You" : "Learner"}:</b> {comment.body} · {new Date(comment.created_at).toLocaleDateString()}</p>)}<form action={addProjectComment}><input type="hidden" name="role" value="mentor" /><input type="hidden" name="project_id" value={project.id} /><label>Guidance<textarea name="body" required maxLength={4000} /></label><button className="button button-outline">Add project comment</button></form></section>; })}
        <Link className="text-link" href="/mentor/reviews">Open review queue →</Link>
      </article>;
    }) : <EmptyState title="No learners assigned" detail="An administrator must create an active mentor assignment before learner records are visible." />}
  </DashboardShell>;
}
