import { AuthPage } from "@/components/auth/auth-page";
import { redirect } from "next/navigation";
import { dashboardPath, getCurrentProfile } from "@/lib/auth/permissions";
export default async function Page(){const current=await getCurrentProfile();if(current)redirect(dashboardPath(current.profile.role));return <AuthPage mode="signup"/>}
