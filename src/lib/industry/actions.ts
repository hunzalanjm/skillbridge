"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/permissions";

const val = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const uuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
const levels = ["Beginner", "Intermediate", "Advanced", "Expert"];

export async function saveSector(form: FormData): Promise<void> {
  const { supabase, user } = await requireRole("admin"); const id=val(form,"id"), name=val(form,"name");
  if (!name || name.length>120) return;
  const row={name,description:val(form,"description"),active:form.get("active")==="on"};
  if(id) await supabase.from("industry_sectors").update(row).eq("id",id); else await supabase.from("industry_sectors").insert({...row,created_by:user.id});
  revalidatePath("/admin/industry"); revalidatePath("/learner/industry");
}
export async function saveFamily(form: FormData): Promise<void> {
  const { supabase,user }=await requireRole("admin");const id=val(form,"id"),sector_id=val(form,"sector_id"),name=val(form,"name");
  if(!uuid(sector_id)||!name||name.length>120)return;const row={sector_id,name,description:val(form,"description"),active:form.get("active")==="on"};
  if(id)await supabase.from("industry_job_families").update(row).eq("id",id);else await supabase.from("industry_job_families").insert({...row,created_by:user.id});
  revalidatePath("/admin/industry");revalidatePath("/learner/industry");
}
export async function saveIndustryRole(form: FormData): Promise<void> {
  const { supabase,user }=await requireRole("admin");const id=val(form,"id"),sector_id=val(form,"sector_id"),family=val(form,"family_id"),title=val(form,"title"),experience_level=val(form,"experience_level");
  if(!uuid(sector_id)||!title||title.length>160||!(["Entry","Intermediate","Senior","All levels"].includes(experience_level))||(family&&!uuid(family)))return;
  const row={sector_id,family_id:family||null,title,description:val(form,"description"),experience_level,active:form.get("active")==="on"};
  if(id)await supabase.from("industry_roles").update(row).eq("id",id);else await supabase.from("industry_roles").insert({...row,created_by:user.id});
  revalidatePath("/admin/industry");revalidatePath("/learner/industry");revalidatePath("/mentor/industry");
}
export async function createFrameworkVersion(form: FormData): Promise<void> {
  const {supabase,user}=await requireRole("admin");const role_id=val(form,"role_id");if(!uuid(role_id))return;
  const {data}=await supabase.from("industry_framework_versions").select("version").eq("role_id",role_id).order("version",{ascending:false}).limit(1).maybeSingle();
  await supabase.from("industry_framework_versions").insert({role_id,version:(data?.version??0)+1,status:"Draft",change_description:val(form,"change_description"),effective_date:val(form,"effective_date")||null,created_by:user.id});
  revalidatePath("/admin/industry");
}
export async function setFrameworkStatus(form: FormData): Promise<void> {
  const {supabase}=await requireRole("admin");const id=val(form,"id"),status=val(form,"status");if(!uuid(id)||!["Active","Archived"].includes(status))return;
  await supabase.from("industry_framework_versions").update({status}).eq("id",id);revalidatePath("/admin/industry");revalidatePath("/learner/industry");
}
export async function saveCompetency(form: FormData): Promise<void> {
  const {supabase,user}=await requireRole("admin");const id=val(form,"id"),name=val(form,"name");if(!name||name.length>160)return;
  const row={name,description:val(form,"description"),category:val(form,"category")||"Technical",evidence_criteria:val(form,"evidence_criteria"),active:form.get("active")==="on"};
  if(id)await supabase.from("industry_competencies").update(row).eq("id",id);else await supabase.from("industry_competencies").insert({...row,created_by:user.id});revalidatePath("/admin/industry");
}
export async function saveSkillCatalog(form: FormData): Promise<void> {
  const {supabase,user}=await requireRole("admin");const id=val(form,"id"),name=val(form,"name"),category=val(form,"category");
  if(!name||name.length>120||!["Technical Skills","Soft Skills","Tools & Technologies","Domain Knowledge"].includes(category))return;
  const row={name,category,description:val(form,"description"),active:form.get("active")==="on"};
  if(id)await supabase.from("industry_skill_catalog").update(row).eq("id",id);else await supabase.from("industry_skill_catalog").insert({...row,created_by:user.id});revalidatePath("/admin/industry");
}
export async function saveRequirement(form: FormData): Promise<void> {
  const {supabase}=await requireRole("admin");const id=val(form,"id"),version_id=val(form,"version_id"),competency_id=val(form,"competency_id"),required_level=val(form,"required_level"),weight=Number(val(form,"weight"));
  if(!uuid(version_id)||!uuid(competency_id)||!levels.includes(required_level)||!Number.isInteger(weight)||weight<1||weight>4)return;
  const row={version_id,competency_id,required_level,weight,mandatory:form.get("mandatory")==="on",evidence_required:form.get("evidence_required")==="on",active:form.get("active")==="on"};
  if(id)await supabase.from("industry_requirements").update(row).eq("id",id);else await supabase.from("industry_requirements").insert(row);revalidatePath("/admin/industry");
}
export async function mapRequirementSkill(form: FormData): Promise<void> {
  const {supabase}=await requireRole("admin");const requirement_id=val(form,"requirement_id"),skill_id=val(form,"skill_id");if(!uuid(requirement_id)||!uuid(skill_id))return;
  await supabase.from("industry_requirement_skills").upsert({requirement_id,skill_id},{onConflict:"requirement_id,skill_id"});revalidatePath("/admin/industry");
}
export async function runGapAnalysis(form: FormData): Promise<void> {
  const {supabase}=await requireRole("learner");const role=val(form,"role_id");if(!uuid(role))return;
  await supabase.rpc("run_industry_gap_analysis",{target_role:role});revalidatePath("/learner/gaps");revalidatePath("/learner/progress");revalidatePath("/notifications");
}
export async function markNotification(form: FormData): Promise<void> {
  const {supabase,user}=await requireRole(val(form,"role") as "learner"|"mentor"|"admin");const id=val(form,"id");if(!uuid(id))return;
  await supabase.from("notifications").update({read_at:new Date().toISOString()}).eq("id",id).eq("recipient_id",user.id);revalidatePath("/notifications");
}
export async function markAllNotificationsRead(form: FormData): Promise<void> {
  const role=val(form,"role");if(!["learner","mentor","admin"].includes(role))return;const {supabase,user}=await requireRole(role as "learner"|"mentor"|"admin");
  await supabase.from("notifications").update({read_at:new Date().toISOString()}).eq("recipient_id",user.id).is("read_at",null);revalidatePath("/notifications");
}
export async function archiveNotification(form: FormData): Promise<void> {
  const role=val(form,"role");if(!["learner","mentor","admin"].includes(role))return;const {supabase,user}=await requireRole(role as "learner"|"mentor"|"admin");const id=val(form,"id");if(!uuid(id))return;
  await supabase.from("notifications").update({archived_at:new Date().toISOString()}).eq("id",id).eq("recipient_id",user.id);revalidatePath("/notifications");
}
export async function updateNotificationPreferences(form: FormData): Promise<void> {
  const role=val(form,"role");if(!["learner","mentor","admin"].includes(role))return;const {supabase,user}=await requireRole(role as "learner"|"mentor"|"admin");
  await supabase.from("notification_preferences").upsert({user_id:user.id,skill_reviews:form.get("skill_reviews")==="on",evidence_reviews:form.get("evidence_reviews")==="on",project_updates:form.get("project_updates")==="on",evaluations:form.get("evaluations")==="on",industry_updates:form.get("industry_updates")==="on",announcements:form.get("announcements")==="on"},{onConflict:"user_id"});revalidatePath("/notifications");
}
export async function saveAnnouncement(form: FormData): Promise<void> {
  const {supabase,user}=await requireRole("admin");const id=val(form,"id"),title=val(form,"title"),body=val(form,"body"),status=val(form,"status");
  if(!title||title.length>160||body.length<2||body.length>8000||!["Draft","Published","Archived"].includes(status))return;
  const roles=form.getAll("target_roles").map(String).filter((r)=>["learner","mentor","admin"].includes(r));if(!roles.length)return;
  const row={title,body,target_roles:roles,target_institution_id:val(form,"target_institution_id")||null,status,published_at:status==="Published"?new Date().toISOString():null,expires_at:val(form,"expires_at")||null};
  if(id)await supabase.from("industry_announcements").update(row).eq("id",id);else await supabase.from("industry_announcements").insert({...row,created_by:user.id});revalidatePath("/admin/industry");revalidatePath("/notifications");
}
export async function addProjectComment(form: FormData): Promise<void> {
  const role=val(form,"role");if(!["learner","mentor"].includes(role))return;const {supabase,user}=await requireRole(role as "learner"|"mentor");const project_id=val(form,"project_id"),body=val(form,"body");
  if(!uuid(project_id)||!body||body.length>4000)return;await supabase.from("project_comments").insert({project_id,body,author_id:user.id});revalidatePath("/learner/projects");revalidatePath("/mentor/learners");
}
