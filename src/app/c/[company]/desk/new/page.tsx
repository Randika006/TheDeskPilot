import type { Metadata } from "next";
import { MessageForm } from "@/components/message-form";
import { SubjectField } from "@/components/subject-field";
import { inputStyle, PageHeader, Panel } from "@/components/ui";
import { requireMember } from "@/lib/access";
import { getHelp } from "@/lib/help";
import { createClient } from "@/lib/supabase/server";
import { createTicket } from "./actions";

export const metadata: Metadata = { title: "Report a problem" };

export default async function NewTicketPage() {
  const { company, person } = await requireMember(["customer"]);
  const { articles } = await getHelp();
  const supabase = await createClient();
  const { data: categories, error } = await supabase
    .from("categories").select("id, name")
    .eq("company_id", company.id).eq("is_active", true).order("name")
    .overrideTypes<{ id: string; name: string }[]>();
  if (error) throw new Error(`Could not load categories: ${error.message}`);

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Report a problem" intro="Write in English, Sinhala or Tamil. A person will read it." />
      <Panel>
      <MessageForm action={createTicket} folder={`${company.id}/${person.id}`} label="What happened?" button="Send report">
        {categories.length > 0 && (
          <div className="space-y-1.5">
            <label htmlFor="category_id" className="block font-medium">What is it about?</label>
            <select id="category_id" name="category_id" required defaultValue="" className={`w-full ${inputStyle}`}>
              <option value="" disabled>Choose one</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </div>
        )}
        <SubjectField articles={articles.map(({ id, title }) => ({ id, title }))} />
      </MessageForm>
      </Panel>
    </div>
  );
}
