import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/lib/auth/actions";
import { NotificationLink } from "@/components/dashboard/notification-link";

type Role = "learner" | "mentor" | "admin";
type NavItem = { label: string; href: string };
const nav: Record<Role, NavItem[]> = {
  learner: [{ label: "Overview", href: "/learner/dashboard" }, { label: "My profile", href: "/learner/profile" }, { label: "Skills", href: "/learner/skills" }, { label: "Projects & tasks", href: "/learner/projects" }, { label: "Evidence", href: "/learner/evidence" }, { label: "Evaluations", href: "/learner/evaluations" }, { label: "My progress", href: "/learner/progress" }, { label: "Industry roles", href: "/learner/industry" }, { label: "Gap analysis", href: "/learner/gaps" }, { label: "Reports", href: "/reports" }, { label: "Notifications", href: "/notifications" }],
  mentor: [{ label: "Overview", href: "/mentor/dashboard" }, { label: "My profile", href: "/mentor/profile" }, { label: "Assigned learners", href: "/mentor/learners" }, { label: "Review queue", href: "/mentor/reviews" }, { label: "Evaluations", href: "/mentor/evaluations" }, { label: "Learner analytics", href: "/mentor/analytics" }, { label: "Industry requirements", href: "/mentor/industry" }, { label: "Reports", href: "/reports" }, { label: "Notifications", href: "/notifications" }],
  admin: [{ label: "Overview", href: "/admin/dashboard" }, { label: "Users", href: "/admin/users" }, { label: "Institutions", href: "/admin/institutions" }, { label: "Reports", href: "/reports" }, { label: "Industry frameworks", href: "/admin/industry" }, { label: "Announcements", href: "/admin/industry#announcements" }, { label: "Notifications", href: "/notifications" }],
};
const title: Record<Role, string> = { learner: "Learner workspace", mentor: "Mentor workspace", admin: "Administration" };

export function DashboardShell({ role, name, email, active, children }: { role: Role; name: string; email: string; active: string; children: ReactNode }) {
  const profileHref = role === "admin" ? "/admin/dashboard" : `/${role}/profile`;
  return <div className={`dashboard-app dashboard-${role}`}>
    <aside className="dashboard-sidebar">
      <Link className="dashboard-brand" href="/"><span className="brand-mark">S</span><span>Skill<span className="brand-accent">Bridge</span></span></Link>
      <p className="dashboard-side-label">{title[role]}</p>
      <nav aria-label={`${role} navigation`}>{nav[role].map((item) => <Link key={item.href} className={active === item.href ? "is-active" : ""} href={item.href}>{item.label}</Link>)}</nav>
      <div className="dashboard-sidebar-bottom"><span>Industry–Academia<br />Progress Platform</span><Link href="/">Visit public site ↗</Link></div>
    </aside>
    <div className="dashboard-main-column">
      <header className="dashboard-header">
        <details className="dashboard-mobile-menu"><summary aria-label="Open navigation"><span></span><span></span><span></span></summary><nav aria-label="Mobile navigation">{nav[role].map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}</nav></details>
        <Link className="dashboard-mobile-brand" href="/">Skill<span>Bridge</span></Link>
        <div className="dashboard-header-right"><NotificationLink/><details className="profile-menu"><summary><span className="mini-avatar">{name.slice(0, 1).toUpperCase() || "U"}</span><span className="profile-menu-name">{name}<small>{email}</small></span><span aria-hidden="true">⌄</span></summary><div className="profile-menu-panel"><Link href={profileHref}>{role === "admin" ? "Admin overview" : "Profile settings"}</Link><form action={signOut}><button>Log out</button></form></div></details></div>
      </header>
      <main className="dashboard-content">{children}</main>
    </div>
  </div>;
}

export function DashboardHeading({ kicker, title, description }: { kicker: string; title: string; description: string }) {
  return <div className="dashboard-page-heading"><p className="section-kicker">{kicker}</p><h1>{title}</h1><p>{description}</p></div>;
}

export function EmptyState({ title, detail, href, action }: { title: string; detail: string; href?: string; action?: string }) {
  return <div className="dashboard-empty"><span aria-hidden="true">◇</span><h3>{title}</h3><p>{detail}</p>{href && action && <Link className="text-link" href={href}>{action} <span>→</span></Link>}</div>;
}

export function DashboardLoading() {
  return <main className="dashboard-loading" aria-busy="true" aria-label="Loading dashboard"><span className="dashboard-loading-mark" /><span className="dashboard-loading-line" /><span className="dashboard-loading-line short" /><span className="dashboard-loading-cards"><i /><i /><i /></span></main>;
}
