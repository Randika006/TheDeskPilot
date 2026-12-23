import { Bell, BookOpen, Building2, ChartColumn, Clock, Languages, LockKeyhole, MessagesSquare, PenLine, ScrollText, Share2, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { SitePage } from "@/components/site";
import { primaryButton, secondaryButton } from "@/components/ui";
import aiPicture from "@/images/ai-notes.png";
import inboxPicture from "@/images/inbox.png";
import { getRootDomain } from "@/lib/company-address";
import { openCompany } from "./actions";

// Everything on this page must be true. The AI numbers come from docs/AI.md.

const STEPS = [
  { title: "Open your support desk", text: "Create an account, name your company and choose its web address. It works straight away." },
  { title: "Invite your team", text: "Add agents and team leaders, choose who handles which problems, and set how fast customers must get a reply." },
  { title: "Share your chat", text: "Send customers a link, or add a \"Chat with us\" button to your own website. They write to you there and follow each problem until it is solved." },
];

const FEATURES = [
  { icon: <MessagesSquare />, title: "One place for every problem", text: "Messages, photos, files and private team notes stay together on one ticket. New messages appear without a refresh." },
  { icon: <Share2 />, title: "Work is shared fairly", text: "Each ticket goes to an agent who handles that kind of problem and has the least work." },
  { icon: <Clock />, title: "Nobody is forgotten", text: "You set the reply times. If a customer waits too long, the agent is warned, then the team leader, then the admin." },
  { icon: <BookOpen />, title: "A help centre of your own", text: "Write answers to common questions once. Customers can search them, and the AI uses them to draft replies." },
  { icon: <Bell />, title: "Customers stay informed", text: "They see how far their ticket is and when to expect an answer, and get an email when you reply." },
  { icon: <ChartColumn />, title: "Reports for managers", text: "See how many tickets came in, how fast they were solved, and where customers are unhappy." },
];

const SECURITY = [
  { icon: <LockKeyhole />, title: "Your data stays yours", text: "The database checks every row before it gives it out. One company can never read another's tickets, even if a page has a mistake." },
  { icon: <ScrollText />, title: "Every change is recorded", text: "Admins see who changed what, and when. Nobody can edit that list." },
  { icon: <ShieldCheck />, title: "Tested on every update", text: "Automatic tests try to break in as another company, as a customer and as a stranger." },
];

const QUESTIONS = [
  { question: "Do my customers need to install anything?", answer: "No. They open your chat in a browser, on a phone or a computer, and type a code that we send to their email. They don't need a password." },
  { question: "Can customers write in Sinhala or Tamil?", answer: "Yes, also with English letters. Staff see an English translation of the first message, and can translate any later message with one click. The buttons and menus are in English only for now." },
  { question: "Does the AI answer my customers?", answer: "No. It suggests a reply, and a person reads it, changes it and sends it. Everything also works when the AI is switched off." },
  { question: "How good is the AI?", answer: "We tested it with 80 made-up tickets that a person had labelled. It caught 21 of the 25 urgent ones, and a simple word search caught 5. It is weaker at choosing the category: right in 69% of the tickets, and the word search in 63%." },
  { question: "What is missing?", answer: "There is no phone app, and no connection to WhatsApp and Facebook. The button on your website opens the chat in a new tab, not in a small window. Reply times also count nights and weekends." },
];

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const hasError = (await searchParams).error === "address";

  return (
    <SitePage>
      <section className="border-b border-line bg-white">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[5fr_6fr] lg:py-20">
          <div className="space-y-6">
            <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">Every customer problem, tracked until it is solved.</h1>
            <p className="max-w-prose text-lg text-muted">
              DeskPilot gives your company its own support desk. Customers report problems in one place, the right person
              answers, and you see who is still waiting.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/signup" className={primaryButton}>Set up your company</Link>
              <Link href="/#how" className={secondaryButton}>See how it works</Link>
            </div>
            <p className="text-sm text-muted">Free. No bank card needed.</p>
          </div>
          <figure className="space-y-2">
            <Image
              src={inboxPicture} preload sizes="(min-width: 1024px) 600px, 100vw" className="rounded-xl border border-line shadow-lg"
              alt="The DeskPilot inbox: a list of tickets with their urgency, their status and the time by which each customer needs a reply."
            />
            <figcaption className="text-sm text-muted">The inbox of Kandy Connect, a company we made up.</figcaption>
          </figure>
        </div>
      </section>

      <Section title="Complaints get lost between the hotline, Facebook and email">
        <p className="max-w-3xl text-lg text-muted">
          Customers explain the same problem again and again. Staff don&apos;t know who is handling it. Managers can&apos;t
          see how long people have been waiting. DeskPilot puts each problem on one ticket, with one owner and one deadline.
        </p>
      </Section>

      <Section id="how" title="Ready in three steps" isWhite>
        <ol className="grid gap-8 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="space-y-2">
              <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-brand font-semibold text-white">{index + 1}</span>
              <h3 className="text-lg font-semibold">{step.title}</h3>
              <p className="text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 flex items-center gap-3 rounded-xl bg-brand-soft px-5 py-4">
          <Building2 aria-hidden className="size-5 shrink-0 text-brand" />
          <span className="min-w-0 break-words">Your own address looks like this: <strong>your-company.{getRootDomain()}</strong></span>
        </p>
      </Section>

      <Section title="What your team gets">
        <CardList items={FEATURES} className="sm:grid-cols-2 lg:grid-cols-3" />
      </Section>

      <Section id="ai" title="AI does the reading and typing. People decide." isWhite>
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <ul className="space-y-6">
            <Point icon={<Languages />} title="Sorts and translates new tickets">
              It reads English, Sinhala and Tamil, finds the category and notices what is urgent. It may raise the urgency, but only a person can lower it.
            </Point>
            <Point icon={<PenLine />} title="Drafts a reply from your own articles">
              An agent checks the draft, changes it and presses Send. Nothing goes to a customer by itself.
            </Point>
            <Point icon={<MessagesSquare />} title="Summarises long conversations">
              Someone who takes over a ticket doesn&apos;t have to read everything first.
            </Point>
          </ul>
          <figure className="space-y-2">
            <Image
              src={aiPicture} sizes="(min-width: 1024px) 540px, 100vw" className="rounded-xl border border-line"
              alt="AI notes above a message in Sinhala: the customer is unhappy, writes Sinhala, and was billed again for something they already paid. An English translation is below."
            />
            <figcaption className="text-sm text-muted">AI notes on a made-up ticket. Staff are always told that they can be wrong.</figcaption>
          </figure>
        </div>
      </Section>

      <Section id="security" title="Private by design">
        <CardList items={SECURITY} className="md:grid-cols-3" />
      </Section>

      <Section id="price" title="Free, with everything included" isWhite>
        <div className="max-w-2xl space-y-4 rounded-xl border border-line p-6 sm:p-8">
          <p className="text-3xl font-semibold tracking-tight">Rs. 0</p>
          <p>DeskPilot is a student project, so there is nothing to pay and no paid plan. These limits keep it running for everybody:</p>
          <ul className="list-disc space-y-1.5 pl-6 text-muted">
            <li>30 new tickets an hour for each customer</li>
            <li>300 AI requests an hour for each company</li>
            <li>5 files on each message, up to 5 MB each</li>
          </ul>
          <p>It comes without a guarantee, so please don&apos;t use it for real customers&apos; private data.</p>
          <Link href="/signup" className={primaryButton}>Set up your company</Link>
        </div>
      </Section>

      <Section id="questions" title="Questions and answers">
        <div className="max-w-3xl divide-y divide-line border-y border-line">
          {QUESTIONS.map(({ question, answer }) => (
            <details key={question} className="group py-1">
              <summary className="cursor-pointer rounded py-3 text-lg font-medium focus-visible:outline-2 focus-visible:outline-brand">{question}</summary>
              <p className="max-w-prose pb-4 text-muted">{answer}</p>
            </details>
          ))}
        </div>
      </Section>

      <Section id="find" title="Looking for a company's support desk?" isWhite>
        <form action={openCompany} className="max-w-xl space-y-2">
          <label htmlFor="company" className="block font-medium">The company&apos;s DeskPilot address</label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex min-w-0 flex-1 items-center rounded-lg border border-field bg-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand">
              <input
                id="company"
                name="company"
                required
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                placeholder="company"
                aria-invalid={hasError}
                aria-describedby={hasError ? "company-error" : undefined}
                className="min-w-0 flex-1 rounded-lg px-3 py-2.5 outline-none"
              />
              <span className="pr-3 text-muted">.{getRootDomain()}</span>
            </div>
            <button className={secondaryButton}>Open desk</button>
          </div>
          {hasError && (
            <p id="company-error" role="alert" className="text-red-700">
              That address isn&apos;t valid. Use 3 to 40 letters, numbers or dashes.
            </p>
          )}
        </form>
      </Section>

      <section className="bg-brand text-white">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-12 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">Give your customers one place to ask for help.</h2>
          <Link href="/signup" className="rounded-lg bg-white px-5 py-2.5 font-medium text-brand hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            Set up your company
          </Link>
        </div>
      </section>
    </SitePage>
  );
}

function Section({ id, title, isWhite, children }: { id?: string; title: string; isWhite?: boolean; children: ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-4 ${isWhite ? "border-y border-line bg-white" : ""}`}>
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-16">
        <h2 className="mb-6 text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{title}</h2>
        {children}
      </div>
    </section>
  );
}

function CardList({ items, className }: { items: { icon: ReactNode; title: string; text: string }[]; className: string }) {
  return (
    <ul className={`grid gap-4 ${className}`}>
      {items.map((item) => (
        <li key={item.title} className="space-y-2 rounded-xl border border-line bg-white p-6">
          <span aria-hidden className="block text-brand">{item.icon}</span>
          <h3 className="text-lg font-semibold">{item.title}</h3>
          <p className="text-muted">{item.text}</p>
        </li>
      ))}
    </ul>
  );
}

function Point({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span aria-hidden className="mt-0.5 text-brand">{icon}</span>
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="text-muted">{children}</p>
      </div>
    </li>
  );
}
