"use client";

import { useState } from "react";
import { Field, linkStyle } from "./ui";

const SHORTEST_WORD = 4; // letters. Shorter ones, such as "the", match everything

// The title of a new ticket. While the customer types, it shows articles with
// the same words, because reading one may be faster than waiting for a reply.
export function SubjectField({ articles }: { articles: { id: string; title: string }[] }) {
  const [subject, setSubject] = useState("");
  const words = subject.toLowerCase().split(/\s+/).filter((word) => word.length >= SHORTEST_WORD);
  const found = articles.filter((article) => words.some((word) => article.title.toLowerCase().includes(word))).slice(0, 3);

  return (
    <div className="space-y-3">
      <Field
        label="Title" name="subject" minLength={3} maxLength={150} hint="For example: No internet since this morning."
        onChange={(event) => setSubject(event.target.value)}
      />
      <div role="status">
        {found.length > 0 && (
          <div className="space-y-1.5 rounded-lg border border-brand-line bg-brand-soft px-4 py-3">
            <p className="font-medium">These articles may help:</p>
            <ul className="space-y-1.5">
              {found.map((article) => (
                <li key={article.id}><a href={`/help/${article.id}`} target="_blank" className={linkStyle}>{article.title}</a></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
