"use client";

import { ArrowRight, Eye, EyeOff, KeyRound, Leaf, LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type UserRole = "STUDENT" | "OPERATOR" | "REVIEWER" | "ADMIN";
type LoginMode = "login" | "register" | "forgot";

interface AuthResult {
  id?: string;
  email?: string;
  role?: UserRole;
  pseudonymToken?: string | null;
  error?: string;
  message?: string;
  details?: { field?: string; message?: string }[];
  resetToken?: string;
  expiresInMinutes?: number;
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
      return "/reviewer";
    case "ADMIN":
      return "/admin";
  }
};

async function postAuthRequest(
  path: string,
  body: Record<string, string>,
): Promise<AuthResult> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  const result = (await response.json().catch(() => ({}))) as AuthResult;

  if (!response.ok) {
    const details = result.details
      ?.filter(
        (detail): detail is { field: string; message: string } =>
          typeof detail.field === "string" &&
          typeof detail.message === "string",
      )
      .map(({ field, message }) => `${field}: ${message}`);
    throw new Error(
      result.message ??
        (details?.length ? details.join(" ") : result.error) ??
        `Request failed (${response.status}).`,
    );
  }

  return result;
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<LoginMode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function fillDemoAccount(accountEmail: string) {
    setEmail(accountEmail);
    setPassword("Pilot@2026");
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const registering = mode === "register";
      const result = await postAuthRequest(
        registering ? "/api/auth/register" : "/api/auth/login",
        {
          ...(registering ? { fullName } : {}),
          email,
          password,
        },
      );

      if (!result.role) {
        throw new Error(
          `Unable to ${
            registering ? "create your account" : "sign in"
          }. Please try again.`,
        );
      }

      router.replace(
        registering ? "/student" : pathForRole(result.role),
      );
      router.refresh();
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : `Unable to ${
              mode === "register" ? "create your account" : "sign in"
            }. Please try again.`,
      );
      setBusy(false);
    }
  }

  async function handleRequestReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    setResetToken("");

    try {
      const result = await postAuthRequest("/api/auth/forgot-password", {
        email,
      });
      if (!result.resetToken) {
        throw new Error("The server did not return a reset verification code.");
      }
      setResetToken(result.resetToken);
      setNotice(
        `Verification code generated. It expires in ${
          result.expiresInMinutes ?? 15
        } minutes.`,
      );
    } catch (resetError) {
      setError(
        resetError instanceof Error
          ? resetError.message
          : "Unable to request a reset code.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (newPassword.length < 8) {
      setError("Your new password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The password confirmation does not match.");
      return;
    }

    setBusy(true);
    try {
      const result = await postAuthRequest("/api/auth/reset-password", {
        email,
        resetToken,
        newPassword,
      });
      setMode("login");
      setPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setResetToken("");
      setNotice(
        result.message ??
          "Password updated successfully. You can now sign in.",
      );
    } catch (resetError) {
      setError(
        resetError instanceof Error
          ? resetError.message
          : "Unable to reset your password.",
      );
    } finally {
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
              {mode !== "forgot" ? (
                <div className="mb-6 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError("");
                    setNotice("");
                  }}
                  aria-pressed={mode === "login"}
                  className={`rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                    mode === "login"
                      ? "bg-white text-emerald-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError("");
                    setNotice("");
                  }}
                  aria-pressed={mode === "register"}
                  className={`rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                    mode === "register"
                      ? "bg-white text-emerald-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  New User Registration
                </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError("");
                    setNotice("");
                  }}
                  className="mb-6 text-sm font-semibold text-emerald-800 hover:text-emerald-950"
                >
                  ← Back to Sign In
                </button>
              )}
              <p className="text-sm font-semibold text-emerald-800">
                {mode === "register"
                  ? "Join your campus community"
                  : mode === "forgot"
                    ? "Student account recovery"
                    : "Welcome back"}
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
                {mode === "register"
                  ? "Create your account"
                  : mode === "forgot"
                    ? "Reset Student Password"
                    : "Sign in to your account"}
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-500">
                {mode === "register"
                  ? "Create a student account to get started."
                  : mode === "forgot"
                    ? "Request a verification code using your student email."
                    : "Use your campus pilot account to continue."}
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

            {notice && (
              <div
                role="status"
                className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
              >
                {notice}
              </div>
            )}

            {mode === "forgot" ? (
              <div className="mt-7 space-y-5">
                <form onSubmit={handleRequestReset} className="space-y-4">
                  <div>
                    <label htmlFor="reset-email" className="mb-2 block text-sm font-semibold text-slate-700">
                      Student email
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@klu.edu.in"
                      className="w-full rounded-2xl border border-slate-200 bg-[#fbfcfa] px-4 py-3.5 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-2xl bg-emerald-800 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
                  >
                    {busy ? "Requesting…" : "Request Reset Code"}
                  </button>
                </form>

                {resetToken && (
                  <form
                    onSubmit={handleResetPassword}
                    className="space-y-4 border-t border-slate-200 pt-5"
                  >
                    <div>
                      <label htmlFor="reset-token" className="mb-2 block text-sm font-semibold text-slate-700">
                        15-minute verification code
                      </label>
                      <input
                        id="reset-token"
                        readOnly
                        value={resetToken}
                        className="w-full rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 font-mono text-sm text-emerald-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="new-password" className="mb-2 block text-sm font-semibold text-slate-700">
                        New password
                      </label>
                      <input
                        id="new-password"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(event) => setNewPassword(event.target.value)}
                        className="w-full rounded-2xl border border-slate-200 bg-[#fbfcfa] px-4 py-3.5 text-sm outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                      />
                    </div>
                    <div>
                      <label htmlFor="confirm-password" className="mb-2 block text-sm font-semibold text-slate-700">
                        Confirm new password
                      </label>
                      <input
                        id="confirm-password"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(event) =>
                          setConfirmPassword(event.target.value)
                        }
                        className="w-full rounded-2xl border border-slate-200 bg-[#fbfcfa] px-4 py-3.5 text-sm outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-2xl bg-emerald-800 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-60"
                    >
                      {busy ? "Updating password…" : "Reset Password"}
                    </button>
                  </form>
                )}
              </div>
            ) : (
            <form onSubmit={handleSubmit} className="mt-7 space-y-5">
              {mode === "register" && (
                <div>
                  <label htmlFor="fullName" className="mb-2 block text-sm font-semibold text-slate-700">
                    Full Name
                  </label>
                  <input
                    id="fullName"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-2xl border border-slate-200 bg-[#fbfcfa] px-4 py-3.5 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                  />
                </div>
              )}
              <div>
                <label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-700">
                  Campus email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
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
                    autoComplete={
                      mode === "register"
                        ? "new-password"
                        : "current-password"
                    }
                    required
                    minLength={mode === "register" ? 8 : undefined}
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
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setError("");
                      setNotice("");
                      setResetToken("");
                      setNewPassword("");
                      setConfirmPassword("");
                    }}
                    className="mt-2 text-sm font-semibold text-emerald-800 hover:text-emerald-950"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-800 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900 focus:outline-none focus:ring-4 focus:ring-emerald-700/20 disabled:cursor-wait disabled:opacity-60"
              >
                {busy
                  ? mode === "register"
                    ? "Creating account…"
                    : "Signing in…"
                  : mode === "register"
                    ? "Create Account"
                    : "Sign In"}
                {!busy && <ArrowRight size={17} />}
              </button>
            </form>
            )}

            {mode === "login" && (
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
            )}

            <p className="mt-8 text-center text-xs leading-5 text-slate-400">
              This portal supports wellbeing activities and resources; it is
              not a clinical service.
            </p>
            <p className="mt-2 text-center text-xs leading-5 text-slate-400">
              Operator and Reviewer accounts are provisioned exclusively via
              the Admin Gateway.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
