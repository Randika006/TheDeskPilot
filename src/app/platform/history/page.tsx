import type { Metadata } from "next";
import { PageHeader, Panel } from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/platform";
import { PlatformFrame } from "../frame";
import { HistoryList } from "../history-list";

export const metadata: Metadata = { title: "History" };

export default async function PlatformHistoryPage() {
  await requirePlatformAdmin();
  return (
    <PlatformFrame>
      <PageHeader title="History" intro="The latest 100 things that superadmins changed. Nobody can edit this list, and each company sees its own part." />
      <Panel><HistoryList /></Panel>
    </PlatformFrame>
  );
}
