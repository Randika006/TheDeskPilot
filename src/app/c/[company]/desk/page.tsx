import { requireMember } from "@/lib/access";

export default async function DeskPage() {
  const { membership } = await requireMember();

  return (
    <div className="space-y-3">
      <h1 className="text-3xl font-semibold tracking-tight">Hello, {membership.full_name}</h1>
      <p className="text-slate-600">Tickets are not ready yet. They will appear here.</p>
    </div>
  );
}
