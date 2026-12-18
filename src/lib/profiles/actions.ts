"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { requireRole } from "@/lib/auth/permissions";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const list = (value: string) => [...new Set(value.split(",").map((entry) => entry.trim()).filter(Boolean))].slice(0, 20);
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

async function uploadSelectedAvatar(supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createSupabaseServerClient>>, userId: string, form: FormData) {
  const value = form.get("avatar");
  if (value === null || (value instanceof File && value.size === 0 && !value.name)) return { path: null, error: null };
  if (!(value instanceof File) || value.size < 1 || value.size > AVATAR_MAX_BYTES || !["image/jpeg", "image/png", "image/webp"].includes(value.type)) {
    return { path: null, error: "Choose a JPG, PNG, or WebP image under 5 MB." };
  }
  const extension = value.type === "image/png" ? "png" : value.type === "image/webp" ? "webp" : "jpg";
  const path = `${userId}/${randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from("avatars").upload(path, value, { upsert: false, contentType: value.type, cacheControl: "3600" });
  if (error) return { path: null, error: "The profile picture could not be uploaded. Check your connection and the private avatars bucket permissions." };
  return { path, error: null };
}

async function removeUploadedAvatar(supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createSupabaseServerClient>>, path: string | null) {
  if (path) await supabase.storage.from("avatars").remove([path]);
}

export async function saveLearnerProfile(form: FormData) {
  const { supabase, user, profile } = await requireRole("learner");
  const fullName = text(form, "full_name");
  const phone = text(form, "phone");
  const educationLevel = text(form, "education_level");
  const yearText = text(form, "graduation_year");
  const year = yearText ? Number(yearText) : null;
  if (!fullName || fullName.length > 160 || phone.length > 40 || !educationLevel || educationLevel.length > 100 || (year !== null && (!Number.isInteger(year) || year < 1950 || year > 2200))) return { error: "Check the name, education level, phone number, and graduation year." };
  const avatar = await uploadSelectedAvatar(supabase, user.id, form);
  if (avatar.error) return { error: avatar.error };
  const commonChanges: { full_name: string; phone: string | null; avatar_url?: string } = { full_name: fullName, phone: phone || null };
  if (avatar.path) commonChanges.avatar_url = avatar.path;
  const { error: commonError } = await supabase.from("profiles").update(commonChanges).eq("id", user.id);
  if (commonError) { await removeUploadedAvatar(supabase, avatar.path); return { error: avatar.path ? "The picture uploaded, but your profile record could not save it. Please retry." : "Personal information could not be saved." }; }
  const { error } = await supabase.from("learner_profiles").update({
    education_level: educationLevel,
    institution_id: text(form, "institution_id") || null,
    department: text(form, "department") || null,
    enrollment_number: text(form, "enrollment_number") || null,
    bio: text(form, "bio") || null,
    degree_program: text(form, "degree_program") || null,
    graduation_year: year,
    career_interests: list(text(form, "career_interests")),
    career_objective: text(form, "career_objective") || null,
  }).eq("id", user.id);
  if (error) {
    if (avatar.path) { await supabase.from("profiles").update({ avatar_url: profile.avatar_url }).eq("id", user.id); await removeUploadedAvatar(supabase, avatar.path); }
    return { error: "Academic and career information could not be saved. Confirm migration 002 has been applied." };
  }
  revalidatePath("/learner/dashboard");
  revalidatePath("/learner/profile");
  return { success: avatar.path ? "Your profile and picture have been saved." : "Your learner profile has been saved." };
}

export async function saveMentorProfile(form: FormData) {
  const { supabase, user, profile } = await requireRole("mentor");
  const fullName = text(form, "full_name");
  const phone = text(form, "phone");
  const designation = text(form, "designation");
  const organization = text(form, "organization");
  const experience = Number(text(form, "years_of_experience"));
  const bio = text(form, "bio");
  const expertise = list(text(form, "areas_of_expertise"));
  if (!fullName || fullName.length > 160 || phone.length > 40 || !designation || designation.length > 160 || !organization || organization.length > 160 || !Number.isInteger(experience) || experience < 0 || experience > 70 || bio.length > 2000 || expertise.some((item) => item.length > 80)) return { error: "Check the required fields and keep experience between 0 and 70 years." };
  const avatar = await uploadSelectedAvatar(supabase, user.id, form);
  if (avatar.error) return { error: avatar.error };
  const commonChanges: { full_name: string; phone: string | null; avatar_url?: string } = { full_name: fullName, phone: phone || null };
  if (avatar.path) commonChanges.avatar_url = avatar.path;
  const { error: commonError } = await supabase.from("profiles").update(commonChanges).eq("id", user.id);
  if (commonError) { await removeUploadedAvatar(supabase, avatar.path); return { error: avatar.path ? "The picture uploaded, but your profile record could not save it. Please retry." : "Personal information could not be saved." }; }
  const { error } = await supabase.from("mentor_profiles").update({ designation, organization, years_of_experience: experience, bio: bio || null, areas_of_expertise: expertise }).eq("id", user.id);
  if (error) {
    if (avatar.path) { await supabase.from("profiles").update({ avatar_url: profile.avatar_url }).eq("id", user.id); await removeUploadedAvatar(supabase, avatar.path); }
    return { error: "Professional information could not be saved. The profile picture upload was rolled back." };
  }
  revalidatePath("/mentor/dashboard");
  revalidatePath("/mentor/profile");
  return { success: avatar.path ? "Your mentor profile and picture have been saved." : "Your mentor profile has been saved." };
}
