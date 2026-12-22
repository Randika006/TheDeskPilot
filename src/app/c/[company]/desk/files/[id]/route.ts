import { requireMember } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";

// Opens an attached file. The database decides whether this person may see it.
// Then we send them to a private link that works for one minute.
export async function GET(_: Request, { params }: RouteContext<"/c/[company]/desk/files/[id]">) {
  const { company } = await requireMember();
  const { id } = await params;
  const supabase = await createClient();

  const { data: file } = await supabase
    .from("attachments").select("path")
    .eq("company_id", company.id).eq("id", id)
    .maybeSingle<{ path: string }>();
  if (!file) return new Response("File not found", { status: 404 });

  const { data: link } = await supabase.storage.from("attachments").createSignedUrl(file.path, 60);
  if (!link) return new Response("File not found", { status: 404 });
  // The browser must not remember this answer: the next person to use the same
  // computer could open the file without permission.
  return new Response(null, { status: 307, headers: { location: link.signedUrl, "cache-control": "no-store" } });
}
