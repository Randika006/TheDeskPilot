"use client";

import { useState } from "react";
import { Field } from "@/components/ui";
import { suggestSlug } from "@/lib/company-address";

// The name and the web address. The address follows the name until the person
// types an address of their own. It becomes lower case when it is saved, not
// while typing, which would move the cursor.
export function CompanyFields({ rootDomain }: { rootDomain: string }) {
  const [name, setName] = useState("");
  const [typed, setTyped] = useState<string>();
  const slug = typed ?? suggestSlug(name);

  return (
    <>
      <Field
        label="Company name" name="name" autoComplete="organization" minLength={2} maxLength={80}
        value={name} onChange={(event) => setName(event.target.value)}
      />
      <Field
        label="Web address" name="slug" autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={40}
        value={slug} onChange={(event) => setTyped(event.target.value)}
        hint="3 to 40 letters, numbers or dashes. It can't be changed later."
      />
      <p className="rounded-lg bg-brand-soft px-4 py-3 break-all">
        <span className="text-sm text-muted">Your customers will open</span><br />
        <strong>{slug.toLowerCase() || "your-company"}.{rootDomain}</strong>
      </p>
    </>
  );
}
