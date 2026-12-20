import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth/permissions";
export async function NotificationLink(){const current=await getCurrentProfile();if(!current)return <Link href="/login">Notifications</Link>;const {count}=await current.supabase.from("notifications").select("id",{count:"exact",head:true}).eq("recipient_id",current.user.id).is("read_at",null).is("archived_at",null);return <Link className="notification-placeholder" href="/notifications" aria-label={`${count??0} unread notifications`}>Notifications{count?` (${count})`:""}</Link>;}
