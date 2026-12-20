"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/permissions";

const value = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const oneOf = (value: string, allowed: string[]) => allowed.includes(value);
const skillLevels = ["Beginner", "Intermediate", "Advanced", "Expert"];
const skillCategories = ["Technical Skills", "Soft Skills", "Tools & Technologies", "Domain Knowledge"];
const projectStatuses = ["Planning", "In Progress", "Completed", "On Hold"];
const taskStatuses = ["To Do", "In Progress", "Completed"];
const taskPriorities = ["Low", "Medium", "High"];
const evidenceStatuses = ["Under Review", "Approved", "Rejected", "Revision Requested"];
const criteria = ["Technical Knowledge", "Practical Implementation", "Problem Solving", "Communication", "Code Quality", "Documentation", "Professional Skills"];

export async function saveSkill(form: FormData): Promise<void> {
  const { supabase, user } = await requireRole("learner");
  const id = value(form, "id"), name = value(form, "name"), category = value(form, "category"), claimed_level = value(form, "level");
  if (!name || name.length > 120 || !oneOf(category, skillCategories) || !oneOf(claimed_level, skillLevels)) return;
  const row = { learner_id: user.id, name, category, claimed_level, description: value(form, "description") };
  if (id) await supabase.from("learner_skills").update({ name, category, claimed_level, description: row.description }).eq("id", id).eq("learner_id", user.id);
  else await supabase.from("learner_skills").insert(row);
  revalidatePath("/learner/skills");
}

export async function deleteSkill(form: FormData): Promise<void> {
  const { supabase, user } = await requireRole("learner");
  await supabase.from("learner_skills").update({ archived: true }).eq("id", value(form, "id")).eq("learner_id", user.id);
  revalidatePath("/learner/skills");
}

export async function saveProject(form: FormData): Promise<void> {
  const { supabase, user } = await requireRole("learner");
  const id = value(form, "id"), title = value(form, "title"), status = value(form, "status") || "Planning";
  if (!title || title.length > 160 || !oneOf(status, projectStatuses)) return;
  const technologies = value(form, "technologies").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 30);
  const projectFields = { title, description: value(form, "description"), objectives: value(form, "objectives"), technologies, start_date: value(form, "start_date") || null, expected_completion_date: value(form, "expected_completion_date") || null, actual_completion_date: value(form, "actual_completion_date") || null, status };
  let projectId = id;
  if (id) await supabase.from("projects").update(projectFields).eq("id", id).eq("learner_id", user.id);
  else {
    const { data } = await supabase.from("projects").insert({ ...projectFields, learner_id: user.id }).select("id").single();
    projectId = data?.id ?? "";
  }
  const skillId = value(form, "skill_id");
  if (projectId && form.has("skill_id")) {
    await supabase.from("project_skills").delete().eq("project_id", projectId);
    if (skillId) await supabase.from("project_skills").insert({ project_id: projectId, skill_id: skillId });
  }
  revalidatePath("/learner/projects");
}

export async function deleteProject(form: FormData): Promise<void> {
  const { supabase, user } = await requireRole("learner");
  const id = value(form, "id");
  await supabase.from("projects").delete().eq("id", id).eq("learner_id", user.id);
  revalidatePath("/learner/projects");
}

export async function saveTask(form: FormData): Promise<void> {
  const { supabase } = await requireRole("learner");
  const title = value(form, "title"), priority = value(form, "priority") || "Medium";
  if (!title || title.length > 160 || !oneOf(priority, taskPriorities)) return;
  await supabase.from("project_tasks").insert({ project_id: value(form, "project_id"), title, description: value(form, "description"), priority, due_date: value(form, "due_date") || null });
  revalidatePath("/learner/projects");
}

export async function updateTask(form: FormData): Promise<void> {
  const { supabase } = await requireRole("learner");
  const status = value(form, "status");
  if (!oneOf(status, taskStatuses)) return;
  await supabase.from("project_tasks").update({ status, title: value(form, "title") || undefined, description: value(form, "description") || undefined, priority: value(form, "priority") || undefined, due_date: value(form, "due_date") || null }).eq("id", value(form, "id"));
  revalidatePath("/learner/projects");
}

export async function deleteTask(form: FormData): Promise<void> {
  const { supabase } = await requireRole("learner");
  await supabase.from("project_tasks").delete().eq("id", value(form, "id"));
  revalidatePath("/learner/projects");
}

export async function submitEvidence(form: FormData): Promise<void> {
  const { supabase, user } = await requireRole("learner");
  const file = form.get("file");
  let file_path: string | null = null;
  const external_url = value(form, "url") || null;
  if (file instanceof File && file.size > 0) {
    const mime = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
    if (file.size > 20 * 1024 * 1024 || !mime.includes(file.type)) return;
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const isPdf = file.type === "application/pdf" && new TextDecoder().decode(header.slice(0, 5)) === "%PDF-";
    const isJpeg = file.type === "image/jpeg" && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    const isPng = file.type === "image/png" && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte);
    const isWebp = file.type === "image/webp" && new TextDecoder().decode(header.slice(0, 4)) === "RIFF" && new TextDecoder().decode(header.slice(8, 12)) === "WEBP";
    if (!(isPdf || isJpeg || isPng || isWebp)) return;
    const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1];
    file_path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const upload = await supabase.storage.from("learner-evidence").upload(file_path, file, { contentType: file.type, upsert: false });
    if (upload.error) return;
  } else if (!external_url || !/^https:\/\//i.test(external_url)) return;
  const title = value(form, "title");
  if (!title || title.length > 160) {
    if (file_path) await supabase.storage.from("learner-evidence").remove([file_path]);
    return;
  }
  const { error } = await supabase.from("evidence").insert({ learner_id: user.id, title, description: value(form, "description"), evidence_type: value(form, "type") || (file_path ? "File" : "External link"), project_id: value(form, "project_id") || null, task_id: value(form, "task_id") || null, skill_id: value(form, "skill_id") || null, file_path, external_url });
  if (error && file_path) await supabase.storage.from("learner-evidence").remove([file_path]);
  revalidatePath("/learner/evidence");
}

export async function reviewSkill(form: FormData): Promise<void> {
  const { supabase, user } = await requireRole("mentor");
  const skill_id = value(form, "skill_id"), status = value(form, "status"), verified_level = value(form, "verified_level") || null;
  if (!oneOf(status, ["Verified", "Needs Improvement", "Not Verified"]) || (verified_level && !oneOf(verified_level, skillLevels))) return;
  await supabase.from("skill_reviews").insert({ skill_id, mentor_id: user.id, status, verified_level, comment: value(form, "comment") || "Reviewed", recommendation: value(form, "recommendation") || "" });
  revalidatePath("/mentor/learners");
  revalidatePath("/mentor/reviews");
  revalidatePath("/learner/skills");
}

export async function reviewEvidence(form: FormData): Promise<void> {
  const { supabase, user } = await requireRole("mentor");
  const evidence_id = value(form, "evidence_id"), status = value(form, "status"), feedback = value(form, "feedback");
  if (!oneOf(status, evidenceStatuses) || !feedback || feedback.length > 4000) return;
  await supabase.from("evidence_reviews").insert({ evidence_id, mentor_id: user.id, status, feedback });
  revalidatePath("/mentor/reviews");
  revalidatePath("/learner/evidence");
}

export async function saveEvaluation(form: FormData): Promise<void> {
  const { supabase, user } = await requireRole("mentor");
  const id = value(form, "id"), learner_id = value(form, "learner_id"), publish = value(form, "status") === "Published";
  const scores = criteria.map((criterion) => ({ criterion, score: Number(form.get(`score:${criterion}`)) }));
  if (scores.some(({ score }) => !Number.isInteger(score) || score < 1 || score > 5)) return;
  const body = { learner_id, mentor_id: user.id, status: publish ? "Published" : "Draft", context: value(form, "context"), evaluation_period: value(form, "evaluation_period"), overall_feedback: value(form, "feedback"), strengths: value(form, "strengths"), improvement_areas: value(form, "improvements"), recommendations: value(form, "recommendations"), overall_score: Math.round(scores.reduce((sum, item) => sum + item.score, 0) / scores.length * 100) / 100, published_at: publish ? new Date().toISOString() : null };
  let evaluationId = id;
  if (id) {
    const { data: previous } = await supabase.from("evaluations").select("*").eq("id", id).eq("mentor_id", user.id).eq("status", "Published").maybeSingle();
    if (previous) {
      const { data: newEvaluation, error } = await supabase.from("evaluations").insert({ ...body, revision_of: previous.revision_of ?? previous.id, revision_number: previous.revision_number + 1 }).select("id").single();
      if (error || !newEvaluation) return;
      evaluationId = newEvaluation.id;
      await supabase.from("evaluation_revisions").insert({ evaluation_id: previous.id, editor_id: user.id, snapshot: previous });
    } else {
      const { error } = await supabase.from("evaluations").update(body).eq("id", id).eq("mentor_id", user.id).eq("status", "Draft");
      if (error) return;
    }
  } else {
    const { data: created, error } = await supabase.from("evaluations").insert(body).select("id").single();
    if (error || !created) return;
    evaluationId = created.id;
  }
  const { error: scoreError } = await supabase.from("evaluation_scores").upsert(scores.map(({ criterion, score }) => ({ evaluation_id: evaluationId, criterion, score })), { onConflict: "evaluation_id,criterion" });
  if (scoreError) return;
  revalidatePath("/mentor/evaluations");
  revalidatePath("/learner/evaluations");
}
