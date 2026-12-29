import { Link, Outlet } from "react-router-dom";

export function Shell() {
  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 sm:px-8">
      <header className="flex items-center justify-between gap-4 py-6">
        <Link to="/" className="inline-flex text-2xl font-bold tracking-tight text-brand">Stay</Link>
        <Link to="/account" className="text-sm font-medium text-brand hover:underline">Account</Link>
      </header>
      <main className="flex flex-1 items-start justify-center pb-14 pt-10 sm:pt-16"><Outlet /></main>
    </div>
  );
}
