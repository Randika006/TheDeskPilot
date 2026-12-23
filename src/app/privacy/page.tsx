import type { Metadata } from "next";
import { TextPage } from "@/components/site";
import { CONTACT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = { title: "Privacy", description: "What DeskPilot stores, who can read it, and how to have it deleted." };

export default function PrivacyPage() {
  return (
    <TextPage
      title="Privacy"
      updated="23 December 2026"
      intro="DeskPilot is a student project. Please don't put real private information in it, such as bank card or identity card numbers."
      sections={[
        {
          title: "What we store",
          text: (
            <ul>
              <li>Your name and email address. You sign up with a code from your email. If you later choose a password, it is stored only in a scrambled form that nobody can read.</li>
              <li>The problems, messages, files and ratings that you send.</li>
              <li>A record of changes: who did what, and when.</li>
              <li>
                For one day: when someone asks for a login code, an account, a password link or a login, we keep the
                internet address it came from and a scrambled form of the email. This lets us stop people who send
                many requests. We can&apos;t turn the scrambled form back into the email.
              </li>
            </ul>
          ),
        },
        {
          title: "Who can read it",
          text: (
            <ul>
              <li>The staff of the company you wrote to. Its admins also see your email address. Other companies and other customers see nothing.</li>
              <li>The owners of DeskPilot see how much each company uses it, and the names and email addresses of its admins. Their panel shows no customers and no messages.</li>
              <li>The person who runs this project can open the database when something has to be repaired.</li>
            </ul>
          ),
        },
        {
          title: "Services we use",
          text: (
            <>
              <p>These companies process the information for us:</p>
              <ul>
                <li>Supabase stores the data and files, in Ireland.</li>
                <li>Vercel runs the website, and Resend sends our emails.</li>
                <li>Runware and Anthropic run the AI. It reads the text of tickets to sort, translate and summarise them and to draft replies. It doesn&apos;t get your email address or your files.</li>
              </ul>
              <p>Some of them work outside Sri Lanka.</p>
            </>
          ),
        },
        { title: "Cookies", text: <p>We use cookies only to keep you logged in, on our main site and on every company&apos;s address. There are no adverts, and we don&apos;t follow you to other websites.</p> },
        {
          title: "Seeing, correcting or deleting your information",
          text: (
            <>
              <p>
                Messages and the record of changes can&apos;t be edited in DeskPilot, so that nobody can hide what happened.
                You can still ask us to show, correct or delete your information, and we will do it by hand. We delete
                everything when the project ends.
              </p>
              <p>
                Ask the company you wrote to{CONTACT_EMAIL ? <>, or write to <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-brand underline">{CONTACT_EMAIL}</a></> : null}.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
