import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { toLocalInput } from "@/lib/time";
import { ScheduleForm } from "./form";

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ clip?: string }> }) {
  const user = await requireUser();
  const { clip } = await searchParams;
  const [clips, accounts] = await Promise.all([
    db.clip.findMany({ where: { archived: false }, orderBy: { createdAt: "desc" }, take: 300, select: { id: true, title: true, format: true, caption: true } }),
    db.account.findMany({
      where: { active: true },
      orderBy: [{ groupName: "asc" }, { username: "asc" }],
      select: { id: true, username: true, groupName: true, assignments: { where: { userId: user.id }, select: { userId: true } } },
    }),
  ]);
  const start = new Date(Math.ceil((Date.now() + 15 * 60_000) / 900_000) * 900_000);
  return (
    <>
      <PageHeader title="Schedule posts" sub="Pick clips and accounts. Posts go out automatically as Reels at the set times." />
      <ScheduleForm
        clips={clips}
        accounts={accounts.map((a) => ({ id: a.id, username: a.username, groupName: a.groupName, mine: a.assignments.length > 0 }))}
        initialClip={clip}
        defaultStart={toLocalInput(start)}
      />
    </>
  );
}
