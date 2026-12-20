import { DashboardShell, DashboardHeading, EmptyState } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/auth/permissions";
import { submitEvidence } from "@/lib/progress/actions";

export default async function EvidencePage() {
  const { supabase, profile, user } = await requireRole("learner");
  const [{ data: evidence, error }, { data: skills }, { data: projects }] = await Promise.all([
    supabase.from("evidence").select("*,evidence_reviews(status,feedback,created_at)").eq("learner_id", user.id).order("created_at", { ascending: false }),
    supabase.from("learner_skills").select("id,name").eq("learner_id", user.id).order("name"),
    supabase.from("projects").select("id,title,project_tasks(id,title)").eq("learner_id", user.id).order("title"),
  ]);
  const files = await Promise.all((evidence ?? []).map(async (item) => item.file_path ? [item.id, (await supabase.storage.from("learner-evidence").createSignedUrl(item.file_path, 300)).data?.signedUrl ?? null] as const : [item.id, null] as const));
  const fileUrls = new Map(files);
  return <DashboardShell role="learner" name={profile.full_name} email={profile.email} active="/learner/evidence"><DashboardHeading kicker="MODULE 9" title="Evidence & documents" description="Submit private files or HTTPS links that demonstrate practical work. File links expire after five minutes." />
    <form action={submitEvidence} className="profile-editor-card" encType="multipart/form-data"><h2>Submit evidence</h2><label>Title<input name="title" required maxLength={160} /></label><label>Description<textarea name="description" maxLength={4000} /></label><label>Evidence type<select name="type">{["Screenshot", "PDF document", "Certificate", "Project documentation", "GitHub repository", "Live demo", "Other"].map((x) => <option key={x}>{x}</option>)}</select></label><label>Private file (PDF/JPEG/PNG/WebP, max 20 MB)<input type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp" /></label><label>Or external HTTPS URL<input type="url" name="url" placeholder="https://..." /></label><label>Related skill<select name="skill_id"><option value="">None</option>{(skills ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Project<select name="project_id"><option value="">None</option>{(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label><label>Task ID (optional)<input name="task_id" placeholder="Paste a task ID from this project" /></label><button className="button button-orange">Submit evidence</button></form>
    {error ? <p role="alert">Evidence could not be loaded. Check migrations 003 and 004.</p> : null}
    {evidence?.length ? <section className="dashboard-cards-grid">{evidence.map((item) => <article className="dashboard-info-card" key={item.id}><h3>{item.title}</h3><p>{item.evidence_type} · {new Date(item.created_at).toLocaleDateString()}</p><strong>{item.status}</strong><p>{item.description}</p>{item.external_url && <p><a href={item.external_url} target="_blank" rel="noopener noreferrer">Open submitted link ↗</a></p>}{fileUrls.get(item.id) && <p><a href={fileUrls.get(item.id)!} target="_blank" rel="noopener noreferrer">Open private file (expires in five minutes) ↗</a></p>}{item.evidence_reviews?.map((review: { status: string; feedback: string; created_at: string }, index: number) => <p key={`${item.id}-${index}`}><b>{review.status}:</b> {review.feedback} · {new Date(review.created_at).toLocaleDateString()}</p>)}</article>)}</section> : <EmptyState title="No evidence submitted" detail="Upload work samples or attach an HTTPS project link to build a verifiable record." />}
  </DashboardShell>;
}
