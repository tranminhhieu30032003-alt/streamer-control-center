import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, validateSessionToken } from "@/server/auth/session";
import { DashboardShell } from "@/components/dashboard/Shell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await validateSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/login");
  const { id, email, displayName } = session.user;
  return <DashboardShell user={{ id, email, displayName }}>{children}</DashboardShell>;
}
