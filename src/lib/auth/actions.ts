"use server";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { dashboardPath } from "@/lib/auth/permissions";

function str(form: FormData, key: string) { return String(form.get(key) ?? "").trim(); }
function authError(message: string) { return { error: message }; }
function logAuthFailure(operation: string, error: { message: string; code?: string; status?: number }) {
  if (process.env.NODE_ENV !== "development") return;
  // Supabase errors can contain submitted email addresses. Log only operation and provider diagnostics.
  console.error("[SkillBridge auth]", {
    operation,
    message: error.message.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[redacted-email]"),
    code: error.code,
    status: error.status,
  });
}
export async function signUp(form: FormData) {
  const role=str(form,"role").toLowerCase(), email=str(form,"email").toLowerCase(), password=str(form,"password"), full_name=str(form,"name");
  if (!['learner','mentor'].includes(role)) return authError("Choose Learner or Mentor.");
  if (!full_name || !/^\S+@\S+\.\S+$/.test(email) || password.length<8 || password!==str(form,"confirm")) return authError("Check the required fields and password confirmation.");
  const phone=str(form,"phone");
  const metadata:Record<string,unknown>={role,full_name,phone};
  if(role==="learner"){metadata.education_level=str(form,"education");}
  else {metadata.designation=str(form,"designation");metadata.organization=str(form,"organization");metadata.areas_of_expertise=str(form,"expertise").split(",").map(x=>x.trim()).filter(Boolean);metadata.years_of_experience=Number(form.get("experience"));}
  if(role==="learner"&&!metadata.education_level || role==="mentor"&&(!metadata.designation||!metadata.organization||!Number.isInteger(metadata.years_of_experience)||Number(metadata.years_of_experience)<0||Number(metadata.years_of_experience)>70)) return authError("Complete the role-specific fields with valid values.");
  const supabase=await createSupabaseServerClient();
  const {error}=await supabase.auth.signUp({email,password,options:{data:metadata,emailRedirectTo:`${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/callback?next=/verify-email`}});
  if(error){logAuthFailure("signup",error);return authError(error.message.toLowerCase().includes("already")?"Unable to register with these details. Try signing in or use another email.":"Registration could not be completed. Check your details and try again.");}
  return {success:"Check your email to verify your SkillBridge account."};
}
export async function signIn(form:FormData) {
  const supabase=await createSupabaseServerClient(); const {error}=await supabase.auth.signInWithPassword({email:str(form,"email"),password:str(form,"password")});
  if(error){logAuthFailure("password sign-in",error);return authError("Email or password is incorrect, or the email has not been verified.");}
  const {data:{user}}=await supabase.auth.getUser(); if(!user)return authError("Could not establish a session.");
  const {data:profile}=await supabase.from("profiles").select("role,is_active").eq("id",user.id).maybeSingle();
  if(!profile||!profile.is_active){await supabase.auth.signOut({scope:"local"});return authError("This account is not active. Contact your platform administrator.");}
  redirect(dashboardPath(profile.role));
}
export async function signOut(){const supabase=await createSupabaseServerClient();await supabase.auth.signOut({scope:"local"});redirect("/login");}
export async function requestReset(form:FormData){const email=str(form,"email");if(!/^\S+@\S+\.\S+$/.test(email))return authError("Enter a valid email address.");const supabase=await createSupabaseServerClient();const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:`${process.env.NEXT_PUBLIC_SITE_URL??"http://localhost:3000"}/auth/callback?next=/reset-password`});if(error){logAuthFailure("password recovery",error);return authError("Unable to request a reset right now.");}return {success:"If an account exists for that email, password reset instructions will arrive shortly."};}
export async function resendVerification(form:FormData){const email=str(form,"email");if(!/^\S+@\S+\.\S+$/.test(email))return authError("Enter a valid email address.");const supabase=await createSupabaseServerClient();const {error}=await supabase.auth.resend({type:"signup",email,options:{emailRedirectTo:`${process.env.NEXT_PUBLIC_SITE_URL??"http://localhost:3000"}/auth/callback?next=/verify-email`}});if(error){logAuthFailure("verification resend",error);return authError("Unable to resend verification right now.");}return {success:"If this address needs verification, an email will arrive shortly."};}
export async function updatePassword(form:FormData){const p=str(form,"password"),c=str(form,"confirm");if(p.length<10||p!==c)return authError("Use at least 10 characters and ensure both passwords match.");const supabase=await createSupabaseServerClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return authError("Password reset session is missing or expired. Request a new link.");const {error}=await supabase.auth.updateUser({password:p});if(error){logAuthFailure("password update",error);return authError("Password could not be updated.");}return {success:"Password updated. You can sign in with your new password."};}
