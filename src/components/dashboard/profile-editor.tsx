"use client";

import { useEffect, useRef, useState, useTransition, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { saveLearnerProfile, saveMentorProfile } from "@/lib/profiles/actions";

type Institution = { id: string; name: string };
type ProfileValues = Record<string, string>;

export function ProfileEditor({ role, values, institutions = [], imageUrl }: { role: "learner" | "mentor"; values: ProfileValues; institutions?: Institution[]; imageUrl: string | null }) {
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState("");
  const previewRef = useRef<string | null>(null);
  useEffect(() => () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current); }, []);
  function clearSelectedImage() {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null; setPreviewUrl(null); setSelectedImage(null);
  }
  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null;
    setMessage(null);
    if (file && (!(["image/jpeg", "image/png", "image/webp"].includes(file.type)) || file.size < 1 || file.size > 5 * 1024 * 1024)) {
      event.currentTarget.value = "";
      clearSelectedImage();
      setFileError("Choose a JPG, PNG, or WebP image under 5 MB.");
      return;
    }
    setFileError("");
    setSelectedImage(file);
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = file ? URL.createObjectURL(file) : null;
    setPreviewUrl(previewRef.current);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (fileError) { setMessage({ text: fileError, error: true }); return; }
    const data = new FormData(event.currentTarget);
    if (selectedImage) data.set("avatar", selectedImage, selectedImage.name);
    setMessage(null);
    startTransition(async () => {
      try {
        const result = role === "learner" ? await saveLearnerProfile(data) : await saveMentorProfile(data);
        if ("error" in result) { setMessage({ text: result.error ?? "Profile could not be saved.", error: true }); return; }
        setMessage({ text: result.success ?? "Profile saved." });
        clearSelectedImage(); setFileError(""); ref.current?.reset(); router.refresh();
      } catch {
        setMessage({ text: "Your profile could not be saved. Check your connection and try again.", error: true });
      }
    });
  }
  function cancel() { ref.current?.reset(); clearSelectedImage(); setFileError(""); setMessage(null); }
  return <form ref={ref} className="profile-form" onSubmit={submit}>
    <div className="profile-avatar-field">
      {previewUrl || imageUrl ? <Image src={previewUrl ?? imageUrl ?? ""} alt="Profile picture preview" width={72} height={72} unoptimized /> : <span className="avatar-fallback" aria-hidden="true">{role === "learner" ? "L" : "M"}</span>}
      <label>Profile picture<input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectImage} aria-describedby="avatar-hint" /></label>
      <small id="avatar-hint">JPG, PNG, or WebP. Maximum size 5 MB. The picture is uploaded when you save changes.</small>
    </div>
    <div className="profile-form-grid">
      <label>Full name<input name="full_name" required maxLength={160} defaultValue={values.full_name} /></label>
      <label>Email address<input value={values.email} readOnly aria-describedby="email-note" /><small id="email-note">Email changes require Supabase verification.</small></label>
      <label>Phone number<input name="phone" type="tel" maxLength={40} defaultValue={values.phone} /></label>
      {role === "learner" ? <>
        <label>Education level<input name="education_level" required maxLength={100} defaultValue={values.education_level} /></label>
        <label>Institution<select name="institution_id" defaultValue={values.institution_id}><option value="">Institution not listed / not selected</option>{values.institution_id && !institutions.some((item) => item.id === values.institution_id) && <option value={values.institution_id}>Currently linked institution</option>}{institutions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><small>Selection uses active institutions already in SkillBridge. An existing link is preserved if it is no longer listed.</small></label>
        <label>Department<input name="department" defaultValue={values.department} /></label>
        <label>Degree or program<input name="degree_program" defaultValue={values.degree_program} /></label>
        <label>Enrollment number<input name="enrollment_number" defaultValue={values.enrollment_number} /></label>
        <label>Graduation year<input name="graduation_year" type="number" min="1950" max="2200" defaultValue={values.graduation_year} /></label>
        <label className="profile-wide">About me<textarea name="bio" rows={4} maxLength={2000} defaultValue={values.bio} /></label>
        <label>Career interests <small>Separate items with commas</small><input name="career_interests" defaultValue={values.career_interests} /></label>
        <label>Career objective<input name="career_objective" maxLength={500} defaultValue={values.career_objective} /></label>
      </> : <>
        <label>Professional designation<input name="designation" required maxLength={160} defaultValue={values.designation} /></label>
        <label>Organization<input name="organization" required maxLength={160} defaultValue={values.organization} /></label>
        <label>Years of experience<input name="years_of_experience" type="number" min="0" max="70" required defaultValue={values.years_of_experience} /></label>
        <label>Areas of expertise <small>Separate items with commas</small><input name="areas_of_expertise" defaultValue={values.areas_of_expertise} /></label>
        <label className="profile-wide">Professional bio<textarea name="bio" rows={5} maxLength={2000} defaultValue={values.bio} /></label>
      </>}
    </div>
    {(fileError || message) && <p role="status" className={`profile-feedback${fileError || message?.error ? " is-error" : ""}`}>{fileError || message?.text}</p>}
    <div className="profile-form-actions"><button className="button button-orange" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button><button className="button button-outline" type="button" onClick={cancel} disabled={busy}>Cancel</button></div>
  </form>;
}

export function ProfileAvatar({ role, imageUrl }: { role: "learner" | "mentor"; imageUrl: string | null }) {
  return imageUrl ? <Image className="profile-avatar-image" src={imageUrl} alt="Your profile picture" width={72} height={72} unoptimized /> : <span className="avatar-fallback" aria-hidden="true">{role === "learner" ? "L" : "M"}</span>;
}
