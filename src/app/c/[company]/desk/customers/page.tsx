import { Contact, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Badge, EmptyState, linkStyle, PageHeader, Pages, PAGE_SIZE, SearchForm, secondaryButton } from "@/components/ui";
import { readPage } from "@/lib/form";
import { requireMember } from "@/lib/access";
import { formatDay } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { setCustomerAccess } from "./actions";

export const metadata: Metadata = { title: "Customers" };

type Customer = { id: string; full_name: string; email: string; is_active: boolean; tickets: number; created_at: string };

export default async function CustomersPage({ searchParams }: PageProps<"/c/[company]/desk/customers">) {
  const { company } = await requireMember(["admin"]);
  const { search, page } = readPage(await searchParams);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_customers", { p_company_id: company.id, p_search: search, p_page: page });
  if (error) throw new Error(`Could not load the customers: ${error.message}`);
  const customers = data as Customer[];

  return (
    <div className="space-y-6">
      <PageHeader title="Customers" intro="Everybody who has used your chat. Only admins see their email addresses. Someone who is blocked can't open your desk any more. Their tickets stay, and you can unblock them at any time.">
        <SearchForm action="/desk/customers" search={search} label="Name or email" />
      </PageHeader>
      {customers.length === 0 ? (
        search
          ? <EmptyState icon={<SearchX />} title="No customers found"><p><Link href="/desk/customers" className={linkStyle}>Show all customers</Link></p></EmptyState>
          : page > 1
            ? <EmptyState icon={<Contact />} title="No more customers"><p><Link href="/desk/customers" className={linkStyle}>Back to the first page</Link></p></EmptyState>
            : <EmptyState icon={<Contact />} title="No customers yet"><p>They appear here after their first visit. <Link href="/desk/share" className={linkStyle}>Share your chat</Link></p></EmptyState>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
          {customers.slice(0, PAGE_SIZE).map((customer) => (
            <li key={customer.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5 sm:px-5">
              <span className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                <span className="font-medium break-words">{customer.full_name}</span>{" "}
                {!customer.is_active && <Badge tone="red">Blocked</Badge>}
                <span className="block text-sm break-all text-muted">{customer.email}</span>
              </span>
              <span className="text-sm text-muted">{customer.tickets} {Number(customer.tickets) === 1 ? "ticket" : "tickets"}, since {formatDay(customer.created_at)}</span>
              {/* No key: the form stays, so keyboard focus stays on the button. */}
              <ActionForm
                action={setCustomerAccess} className="flex flex-wrap items-center gap-3"
                button={customer.is_active ? "Block" : "Unblock"} buttonStyle={secondaryButton} buttonLabel={`${customer.is_active ? "Block" : "Unblock"} ${customer.full_name}`}
              >
                <input type="hidden" name="id" value={customer.id} />
                <input type="hidden" name="is_active" value={String(!customer.is_active)} />
              </ActionForm>
            </li>
          ))}
        </ul>
      )}
      <Pages page={page} hasMore={customers.length > PAGE_SIZE} link={(number) => `/desk/customers?${new URLSearchParams({ search, page: String(number) })}`} />
    </div>
  );
}
