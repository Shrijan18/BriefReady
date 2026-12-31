import Link from "next/link";
import { Header } from "@/components/Header";

export default function HowItWorksPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6 sm:py-12 space-y-6">
        <div>
          <Link
            href="/"
            className="text-sm font-medium text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded"
          >
            ← Back to BriefReady
          </Link>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
            How it works and privacy
          </h1>
        </div>

        <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">
            Nothing is guessed or invented
          </h2>
          <p className="text-sm leading-relaxed text-slate-700">
            BriefReady uses AI to spot project details in your client&apos;s message, then runs
            our own strict rules in code. A point is only marked <strong>Confirmed</strong> if
            its exact quote exists in the message and has no vague or uncertain words.
          </p>
          <p className="text-sm leading-relaxed text-slate-700">
            Anything vague, uncertain, or missing is flagged so you can ask the client before
            you start work.
          </p>
        </section>

        <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Privacy</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700">
            <li>
              Emails and phone numbers are replaced with bullets in your browser before the text
              is sent, and checked again on our server.
            </li>
            <li>
              We do not store, log, or save your client&apos;s message anywhere. Your current
              review stays only in your browser tab&apos;s session storage until you click Start
              over.
            </li>
            <li>
              Because BriefReady uses Google&apos;s free Gemini service, Google may use text sent
              to it to improve its products. Please remove any other sensitive details before
              pasting.
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}
