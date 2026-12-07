import { useEffect, useState } from "react";
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import { ApiError, javaFetch } from "@/api/client";
import RoleGuard from "@/auth/RoleGuard";
import { SESSION_TOKEN_KEY } from "@/constants";
import LoginPage from "@/pages/LoginPage";
import OperatorDashboard from "@/pages/OperatorDashboard";
import ReviewerDashboard from "@/pages/ReviewerDashboard";
import StudentDashboard from "@/pages/StudentDashboard";
import StudentFeedback from "@/pages/StudentFeedback";
import StudentRegistrations from "@/pages/StudentRegistrations";
import StudentResources from "@/pages/StudentResources";
import StudentTraining from "@/pages/StudentTraining";
import AdminPage from "@/pages/AdminPage";
import type { AuthUser, UserRole } from "@/types";

const STUDENT_ROLES: UserRole[] = ["STUDENT"];
const OPERATOR_ROLES: UserRole[] = ["OPERATOR", "ADMIN"];
const REVIEWER_ROLES: UserRole[] = ["REVIEWER", "ADMIN"];
const ADMIN_ROLES: UserRole[] = ["ADMIN"];

function homePathForRole(role: UserRole) {
  if (role === "STUDENT") return "/student";
  if (role === "OPERATOR") return "/operator";
  if (role === "ADMIN") return "/admin";
  return "/reviewer";
}

function HomeRedirect() {
  const navigate = useNavigate();
  const [error, setError] = useState("");

  useEffect(() => {
    if (!window.sessionStorage.getItem(SESSION_TOKEN_KEY)) {
      navigate("/login", { replace: true });
      return;
    }

    let active = true;
    void javaFetch<AuthUser>("/api/auth/me")
      .then((user) => {
        if (active) navigate(homePathForRole(user.role), { replace: true });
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
            : "Unable to verify your account.",
        );
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <main className="grid min-h-screen place-items-center px-4 text-center">
      {error ? (
        <p role="alert" className="max-w-md rounded-2xl bg-rose-50 p-5 text-sm text-rose-800">
          {error}
        </p>
      ) : (
        <p className="text-sm font-medium text-slate-500">Checking your account…</p>
      )}
    </main>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/admin"
        element={
          <RoleGuard allowedRoles={ADMIN_ROLES} unauthorizedPath="/login">
            <AdminPage />
          </RoleGuard>
        }
      />
      <Route
        path="/student"
        element={
          <RoleGuard allowedRoles={STUDENT_ROLES}>
            <StudentDashboard />
          </RoleGuard>
        }
      />
      <Route
        path="/student/registrations"
        element={
          <RoleGuard allowedRoles={STUDENT_ROLES}>
            <StudentRegistrations />
          </RoleGuard>
        }
      />
      <Route
        path="/student/feedback"
        element={
          <RoleGuard allowedRoles={STUDENT_ROLES}>
            <StudentFeedback />
          </RoleGuard>
        }
      />
      <Route
        path="/student/training"
        element={
          <RoleGuard allowedRoles={STUDENT_ROLES}>
            <StudentTraining />
          </RoleGuard>
        }
      />
      <Route
        path="/student/resources"
        element={
          <RoleGuard allowedRoles={STUDENT_ROLES}>
            <StudentResources />
          </RoleGuard>
        }
      />
      <Route
        path="/operator"
        element={
          <RoleGuard allowedRoles={OPERATOR_ROLES}>
            <OperatorDashboard />
          </RoleGuard>
        }
      />
      <Route
        path="/reviewer"
        element={
          <RoleGuard allowedRoles={REVIEWER_ROLES}>
            <ReviewerDashboard />
          </RoleGuard>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  );
}
