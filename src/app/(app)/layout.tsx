import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logout } from "../login/actions";
import { NavLink } from "@/components/nav-link";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const links = [
    { href: "/", label: "Overview" },
    { href: "/schedule", label: "Schedule" },
    { href: "/calendar", label: "Calendar" },
    { href: "/posts", label: "Posts" },
    { href: "/clips", label: "Clip library" },
    { href: "/accounts", label: "Accounts" },
    ...(user.role === "ADMIN" ? [{ href: "/team", label: "Team" }] : []),
  ];
  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
          <Link href="/" className="text-lg font-semibold tracking-tight">AlyyHash</Link>
          <nav className="flex flex-wrap gap-1">
            {links.map((l) => <NavLink key={l.href} href={l.href}>{l.label}</NavLink>)}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm text-stone-500">
            <span>{user.name} · {user.role === "ADMIN" ? "Admin" : "Manager"}</span>
            <form action={logout}><button className="btn-ghost">Sign out</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
    </div>
  );
}
