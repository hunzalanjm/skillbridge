import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardHeading,DashboardShell,EmptyState } from "@/components/dashboard/dashboard-shell";
import { MetricCards } from "@/components/analytics/bar-chart";
import { AccountStatusButton } from "@/components/admin/account-status-button";
import { requireRole } from "@/lib/auth/permissions";
import { setMentorAssignment } from "@/lib/admin/actions";

export default async function AdminUserDetail({params}:{params:Promise<{userId:string}>}) {
  const {supabase,profile}=await requireRole("admin");
  const {userId}=await params;
  const {data:person}=await supabase.from("profiles").select("id,full_name,email,phone,role,is_active,created_at,learner_profiles(*),mentor_profiles(*)").eq("id",userId).maybeSingle();
  if(!person)notFound();
  const [skills,projects,evidence,evaluations,assignments,memberships,eligible]=await Promise.all([
    supabase.from("learner_skills").select("id,verification_status").eq("learner_id",userId).eq("archived",false),
    supabase.from("projects").select("id,status").eq("learner_id",userId).eq("archived",false),
    supabase.from("evidence").select("id,status").eq("learner_id",userId),
    supabase.from("evaluations").select("id,status,published_at").eq("learner_id",userId).eq("status","Published"),
    supabase.from("mentor_assignments").select("id,mentor_id,learner_id,active,created_at,mentor:profiles!mentor_assignments_mentor_id_fkey(full_name),learner:profiles!mentor_assignments_learner_id_fkey(full_name)").or(`mentor_id.eq.${userId},learner_id.eq.${userId}`),
    supabase.from("institution_memberships").select("id,membership_role,status,institutions(name),institution_departments(name)").eq("user_id",userId),
    supabase.from("profiles").select("id,full_name").eq("role",person.role==="mentor"?"learner":"mentor").eq("is_active",true).order("full_name").limit(500),
  ]);
  const mentor=person.role==="mentor",learner=person.role==="learner";
  return <DashboardShell role="admin" name={profile.full_name} email={profile.email} active="/admin/users">
    <DashboardHeading kicker={`MODULE 15 · ${person.role.toUpperCase()}`} title={person.full_name} description={`${person.email} · ${person.is_active?"Active account":"Inactive account"} · joined ${new Date(person.created_at).toLocaleDateString()}`}/>
    <AccountStatusButton userId={person.id} active={person.is_active} disabled={person.id===profile.id&&person.is_active}/>
    {learner&&<MetricCards items={[{label:"Skills",value:skills.data?.length??"Unavailable",note:`${skills.data?.filter(s=>s.verification_status==="Verified").length??0} verified`},{label:"Projects",value:projects.data?.length??"Unavailable",note:`${projects.data?.filter(p=>p.status==="Completed").length??0} completed`},{label:"Evidence",value:evidence.data?.length??"Unavailable"},{label:"Published evaluations",value:evaluations.data?.length??"Unavailable"}]}/>}
    {mentor&&<MetricCards items={[{label:"Assigned learners",value:assignments.data?.filter(a=>a.mentor_id===person.id&&a.active).length??"Unavailable"},{label:"Expertise areas",value:person.mentor_profiles?.[0]?.areas_of_expertise?.length??0}]}/>}
    {learner&&<section className="dashboard-info-card"><h2>Learner profile</h2>{person.learner_profiles?.[0]?<dl>{Object.entries(person.learner_profiles[0]).filter(([key])=>key!=="id").map(([key,value])=><div key={key}><dt>{key.replaceAll("_"," ")}</dt><dd>{Array.isArray(value)?value.join(", "):String(value??"Not provided")}</dd></div>)}</dl>:<EmptyState title="No learner profile" detail="No role-specific learner profile was found."/>}</section>}
    {mentor&&<section className="dashboard-info-card"><h2>Mentor expertise and experience</h2>{person.mentor_profiles?.[0]?<><p>{person.mentor_profiles[0].designation} · {person.mentor_profiles[0].organization}</p><p>{person.mentor_profiles[0].years_of_experience} years · {(person.mentor_profiles[0].areas_of_expertise??[]).join(", ")}</p><p>{person.mentor_profiles[0].bio}</p></>:<EmptyState title="No mentor profile" detail="No mentor profile was found."/>}</section>}
    {(mentor||learner)&&<section className="dashboard-section-block"><h2>Mentor assignments</h2>{assignments.data?.length?assignments.data.map(item=><article className="dashboard-info-card" key={item.id}><h3>{item.mentor?.[0]?.full_name??"Mentor"} → {item.learner?.[0]?.full_name??"Learner"}</h3><p>{item.active?"Active":"Ended"}</p><form action={setMentorAssignment}><input type="hidden" name="mentor_id" value={item.mentor_id}/><input type="hidden" name="learner_id" value={item.learner_id}/><label><input type="checkbox" name="active" defaultChecked={item.active}/> Active assignment</label><button className="button button-outline">Save assignment</button></form></article>):<EmptyState title="No mentor assignments" detail="Use this page to create an active relationship."/>}<form action={setMentorAssignment} className="profile-editor-card"><h3>{mentor?"Assign a learner":"Assign a mentor"}</h3><input type="hidden" name={mentor?"mentor_id":"learner_id"} value={person.id}/><label>{mentor?"Learner":"Mentor"}<select name={mentor?"learner_id":"mentor_id"} required><option value="">Select an active account</option>{eligible.data?.map(item=><option key={item.id} value={item.id}>{item.full_name}</option>)}</select></label><label><input type="checkbox" name="active" defaultChecked/> Active assignment</label><button className="button button-orange">Save assignment</button></form></section>}
    <section className="dashboard-info-card"><h2>Institution memberships</h2>{memberships.data?.length?memberships.data.map(m=><p key={m.id}>{m.institutions?.[0]?.name} · {m.institution_departments?.[0]?.name??"No department"} · {m.membership_role} · {m.status}</p>):<p>No verified membership records.</p>}</section>
    <Link className="text-link" href={`/admin/users?role=${person.role}`}>Back to {person.role} directory →</Link>
  </DashboardShell>;
}
