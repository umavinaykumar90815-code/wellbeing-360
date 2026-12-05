"use client";

import { ArrowRight, Eye, EyeOff, KeyRound, Leaf, LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type UserRole = "STUDENT" | "OPERATOR" | "REVIEWER" | "ADMIN";

interface LoginResponse {
  id: string;
  email: string;
  role: UserRole;
  pseudonymToken: string | null;
}

const demoAccounts = [
  { role: "Student", email: "student@klu.edu.in" },
  { role: "Operator", email: "operator@klu.edu.in" },
  { role: "Reviewer", email: "reviewer@klu.edu.in" },
];

const pathForRole = (role: UserRole) => {
  switch (role) {
    case "STUDENT":
      return "/student";
    case "OPERATOR":
      return "/operator";
    case "REVIEWER":
    case "ADMIN":
      return "/reviewer";
  }
};

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function fillDemoAccount(accountEmail: string) {
    setEmail(accountEmail);
    setPassword("Pilot@2026");
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password }),
      });
      const responseText = await response.text();
      let result: LoginResponse | { error?: string };

      try {
        result = JSON.parse(responseText) as LoginResponse | { error?: string };
      } catch {
        result = { error: "Unable to sign in. Please try again." };
      }

      if (!response.ok || !("role" in result)) {
        throw new Error(
          "error" in result && result.error
            ? result.error
            : "Unable to sign in. Please check your credentials.",
        );
      }

      router.replace(pathForRole(result.role));
      router.refresh();
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : "Unable to sign in. Please try again.",
      );
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f7f8f3] px-4 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-[-7rem] size-96 rounded-full bg-emerald-100/70 blur-3xl" />
        <div className="absolute -right-20 bottom-[-8rem] size-[30rem] rounded-full bg-amber-100/70 blur-3xl" />
      </div>

      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-[0_30px_90px_-40px_rgba(20,54,39,0.3)] lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative hidden min-h-[650px] flex-col justify-between overflow-hidden bg-emerald-950 p-10 text-white lg:flex">
          <div className="absolute inset-0 opacity-30">
            <div className="absolute -right-20 top-20 size-80 rounded-full border border-emerald-300/40" />
            <div className="absolute -right-5 top-36 size-52 rounded-full border border-emerald-300/40" />
            <div className="absolute bottom-16 left-16 size-40 rounded-full bg-emerald-500/30 blur-3xl" />
          </div>
          <div className="relative flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-emerald-400 text-emerald-950">
              <Leaf size={22} />
            </span>
            <span className="text-lg font-bold tracking-tight">Wellbeing 360</span>
          </div>
          <div className="relative max-w-md">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-emerald-100">
              <span className="size-1.5 rounded-full bg-emerald-300" />
              A little movement goes a long way
            </p>
            <h1 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
              Make space for
              <span className="block text-emerald-300">your wellbeing.</span>
            </h1>
            <p className="mt-5 max-w-sm text-base leading-7 text-emerald-100/80">
              Find a campus activity, move at your own pace, and know where to
              turn for support.
            </p>
          </div>
          <p className="relative text-xs leading-5 text-emerald-100/55">
            Non-clinical wellbeing activities and resources for the campus
            community.
          </p>
        </section>

        <section className="px-6 py-9 sm:px-10 sm:py-12 lg:px-12 lg:py-14">
          <div className="mx-auto max-w-md">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <span className="grid size-10 place-items-center rounded-2xl bg-emerald-800 text-white">
                <Leaf size={20} />
              </span>
              <span className="text-lg font-bold text-slate-950">Wellbeing 360</span>
            </div>

            <div>
              <p className="text-sm font-semibold text-emerald-800">Welcome back</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
                Sign in to your account
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-500">
                Use your campus pilot account to continue.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-7 space-y-5">
              <div>
                <label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-700">
                  Campus email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@klu.edu.in"
                  className="w-full rounded-2xl border border-slate-200 bg-[#fbfcfa] px-4 py-3.5 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                />
              </div>

              <div>
                <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full rounded-2xl border border-slate-200 bg-[#fbfcfa] px-4 py-3.5 pr-12 text-sm text-slate-950 outline-none transition focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 grid w-12 place-items-center text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-800 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900 focus:outline-none focus:ring-4 focus:ring-emerald-700/20 disabled:cursor-wait disabled:opacity-60"
              >
                {busy ? "Signing in…" : "Sign In"}
                {!busy && <ArrowRight size={17} />}
              </button>
            </form>

            <details className="group mt-7 rounded-2xl border border-emerald-950/10 bg-[#f8faf5]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 text-sm font-semibold text-slate-700 [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2">
                  <KeyRound size={17} className="text-emerald-800" />
                  Pilot Demo Accounts
                </span>
                <span aria-hidden="true" className="text-lg text-slate-400 transition group-open:rotate-45">
                  +
                </span>
              </summary>
              <div className="space-y-2 border-t border-emerald-950/10 px-4 py-4">
                <p className="mb-3 text-xs leading-5 text-slate-500">
                  Select an account to fill the sign-in form. Demo password:
                  <span className="ml-1 font-mono font-semibold text-slate-700">Pilot@2026</span>
                </p>
                {demoAccounts.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => fillDemoAccount(account.email)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50/50"
                  >
                    <span>
                      <span className="block text-xs font-bold text-slate-700">{account.role}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">{account.email}</span>
                    </span>
                    <LockKeyhole size={15} className="text-slate-400" />
                  </button>
                ))}
              </div>
            </details>

            <p className="mt-8 text-center text-xs leading-5 text-slate-400">
              This portal supports wellbeing activities and resources; it is
              not a clinical service.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
