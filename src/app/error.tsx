"use client";

import { FormPage, primaryButton } from "@/components/ui";

// Shown when something unexpected goes wrong, such as the database being
// unreachable. The details stay in the server log, not on the screen.
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <FormPage brand="DeskPilot" title="Something went wrong" intro="Wait a moment, then try again.">
      <div><button onClick={() => retry()} className={primaryButton}>Try again</button></div>
    </FormPage>
  );
}
