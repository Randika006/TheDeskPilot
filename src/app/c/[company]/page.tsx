// The front page of one company's space, for example dialog.thedeskpilot.net.
// Day 2 will load the company from the database and show "not found" if it
// isn't registered.
export default async function CompanyPage({ params }: PageProps<"/c/[company]">) {
  const { company } = await params;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <p className="text-lg font-semibold text-teal-800">DeskPilot</p>
      <h1 className="text-4xl font-semibold tracking-tight break-words">
        Support desk: {company}
      </h1>
      <p className="text-lg text-slate-600">
        This address is working. Sign-in and tickets are not ready yet.
      </p>
    </main>
  );
}
