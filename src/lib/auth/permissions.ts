import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
export type Role="learner"|"mentor"|"admin";
export async function requireRole(role:Role){const supabase=await createSupabaseServerClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");const {data:profile}=await supabase.from("profiles").select("id,full_name,email,role,is_active,phone").eq("id",user.id).maybeSingle();if(!profile||!profile.is_active)redirect("/login");if(profile.role!==role)redirect(profile.role==="learner"?"/learner-test":profile.role==="mentor"?"/mentor-test":"/admin-test");return {supabase,user,profile};}
