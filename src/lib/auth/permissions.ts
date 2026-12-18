import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
export type Role="learner"|"mentor"|"admin";
export function dashboardPath(role:Role){return role==="learner"?"/learner/dashboard":role==="mentor"?"/mentor/dashboard":"/admin/dashboard";}
export async function getCurrentProfile(){const supabase=await createSupabaseServerClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return null;const {data:profile}=await supabase.from("profiles").select("id,full_name,email,role,is_active,phone,avatar_url").eq("id",user.id).maybeSingle();if(!profile?.is_active)return null;return {supabase,user,profile};}
export async function requireRole(role:Role){const current=await getCurrentProfile();if(!current)redirect("/login");if(current.profile.role!==role)redirect(dashboardPath(current.profile.role));return current;}
