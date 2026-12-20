import { requirePageUser, isManager } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { pendingCompletion } from "@/lib/notifications";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const path = (await headers()).get("x-pathname") || "";
  if (user.mustChangePassword && !path.startsWith("/perfil")) redirect("/perfil?primer=1");
  let pending: { id: string; title: string; startsAt: string; guests: number; present: number }[] = [];
  if (isManager(user)) {
    const now = new Date();
    const list = (await pendingCompletion()).filter((e) => !e.remindAfter || e.remindAfter < now).slice(0, 5);
    pending = await Promise.all(
      list.map(async (e) => ({
        id: e.id,
        title: e.title,
        startsAt: e.startsAt.toISOString(),
        guests: await prisma.guest.count({ where: { eventId: e.id } }),
        present: await prisma.guest.count({ where: { eventId: e.id, checkedInAt: { not: null } } }),
      })),
    );
  }
  return (
    <AppShell user={{ name: user.name, role: user.role, username: user.username }} pending={pending}>
      {children}
    </AppShell>
  );
}
