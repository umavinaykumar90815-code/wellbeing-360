import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, javaFetch } from "@/api/client";
import { SESSION_TOKEN_KEY } from "@/constants";
import Navbar from "@/components/Navbar";
import type { AuthUser, UserRole } from "@/types";

interface RoleGuardProps {
  allowedRoles: UserRole[];
  unauthorizedPath?: string;
  children: ReactNode;
}

export default function RoleGuard({
  allowedRoles,
  unauthorizedPath = "/",
  children,
}: RoleGuardProps) {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const token = window.sessionStorage.getItem(SESSION_TOKEN_KEY);

    if (!token) {
      navigate("/login", { replace: true });
      return () => {
        active = false;
      };
    }

    void javaFetch<AuthUser>("/api/auth/me")
      .then((authenticatedUser) => {
        if (!active) return;
        if (!allowedRoles.includes(authenticatedUser.role)) {
          navigate(unauthorizedPath, { replace: true });
          return;
        }
        setUser(authenticatedUser);
      })
      .catch((authError: unknown) => {
        if (!active) return;
        if (authError instanceof ApiError && authError.status === 401) {
          window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
          navigate("/login", { replace: true });
          return;
        }
        setError(
          authError instanceof Error
            ? authError.message
            : "Unable to verify your session.",
        );
      });

    return () => {
      active = false;
    };
  }, [allowedRoles, navigate, unauthorizedPath]);

  if (error) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
          {error}
        </div>
      </main>
    );
  }
  if (!user) {
    return (
      <main className="grid min-h-screen place-items-center text-sm font-medium text-slate-500">
        Verifying your account…
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f8f3]">
      <Navbar role={user.role} pseudonymToken={user.pseudonymToken} />
      {children}
    </div>
  );
}
