import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl py-20 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-muted">That procedure or manual isn&apos;t in the shop manual.</p>
      <Link href="/" className="mt-6 inline-block rounded-lg bg-accent px-4 py-2 font-medium text-accent-fg">
        Back to systems
      </Link>
    </div>
  );
}
