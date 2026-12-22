import Link from "next/link";
import { linkStyle } from "@/components/ui";

// Keeps people inside their company's desk when a ticket or page isn't there.
export default function DeskNotFound() {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold tracking-tight">We can&apos;t find that</h1>
      <p className="text-slate-600">It may not exist, or you may not have access to it.</p>
      <p><Link href="/desk" className={linkStyle}>Go to your tickets</Link></p>
    </div>
  );
}
