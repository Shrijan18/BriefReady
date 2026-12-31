import Link from "next/link";

export function Header() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <Link
          href="/"
          className="text-lg font-semibold tracking-tight text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded"
        >
          BriefReady
        </Link>
        <nav aria-label="Main navigation">
          <Link
            href="/how-it-works"
            className="text-sm font-medium text-slate-600 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded px-2 py-1"
          >
            How it works &amp; privacy
          </Link>
        </nav>
      </div>
    </header>
  );
}
