"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  BarChart3,
  EyeOff,
  FileDown,
  Star,
  UsersRound,
} from "lucide-react";
import { useEffect, useState } from "react";
import FeedbackInbox from "@/components/FeedbackInbox";
import type {
  ActivityCategory,
  BarrierCode,
} from "@/app/generated/prisma/client";
import {
  ACCESS_BARRIER_LABELS,
  ACTIVITY_CATEGORY_LABELS,
} from "@/lib/constants";

interface ReviewerMetrics {
  totalSessions: number;
  totalConfirmedRegistrations: number;
  totalAttended: number;
  registrationToAttendanceRate: number | null;
  repeatParticipationRate: number | null;
  averageRating: number | null;
  totalFeedbackCount: number;
  attendanceByCategory: Array<{
    category: ActivityCategory;
    confirmed: number | null;
    attended: number | null;
    suppressed: boolean;
  }>;
  barrierBreakdown: Array<{
    barrierCode: BarrierCode;
    count: number;
  }>;
}

function formatPercent(value: number | null) {
  return value === null ? "—" : `${value.toFixed(1)}%`;
}

export default function ReviewerPage() {
  const [metrics, setMetrics] = useState<ReviewerMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadMetrics() {
      try {
        const response = await fetch("/api/reviewer/metrics", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const result = (await response.json()) as
          | ReviewerMetrics
          | { error?: string };

        if (!response.ok || !("totalSessions" in result)) {
          throw new Error(
            "error" in result && result.error
              ? result.error
              : "Unable to load aggregate metrics.",
          );
        }

        if (active) setMetrics(result);
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load aggregate metrics.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadMetrics();
    return () => {
      active = false;
    };
  }, []);

  const attendanceChartData =
    metrics?.attendanceByCategory.map((item) => ({
      ...item,
      label:
        item.suppressed
          ? `${ACTIVITY_CATEGORY_LABELS[item.category] ?? item.category} (n < 5)`
          : ACTIVITY_CATEGORY_LABELS[item.category] ?? item.category,
    })) ?? [];
  const hasReportableCategoryData = attendanceChartData.some(
    (item) => !item.suppressed,
  );
  const barrierChartData =
    metrics?.barrierBreakdown.map((item) => ({
      ...item,
      label: ACCESS_BARRIER_LABELS[item.barrierCode] ?? item.barrierCode,
    })) ?? [];

  function exportAnonymizedCsv() {
    if (!metrics) return;

    setExporting(true);
    setError("");
    setNotice("");

    try {
      const safeCategories = metrics.attendanceByCategory.flatMap((item) =>
        item.suppressed || item.confirmed === null || item.attended === null
          ? []
          : [{ ...item, confirmed: item.confirmed, attended: item.attended }],
      );
      const suppressedCategories = metrics.attendanceByCategory.some(
        (item) => item.suppressed,
      );
      const rows: Array<Array<string | number>> = [
        ["Wellbeing 360 — Anonymized Program Summary"],
        [],
        ["Category Turnout (only n ≥ 5 distinct attendees)"],
        ["Activity category", "Confirmed registrations", "Attended check-ins"],
        ...safeCategories.map((item) => [
          ACTIVITY_CATEGORY_LABELS[item.category] ?? item.category,
          item.confirmed,
          item.attended,
        ]),
      ];

      if (suppressedCategories) {
        rows.push(["Suppressed categories (n < 5)", "", ""]);
      }

      rows.push(
        [],
        ["Access Barrier Distribution (reportable groups n ≥ 5)"],
        ["Barrier", "Responses"],
      );
      if (metrics.barrierBreakdown.length) {
        rows.push(
          ...metrics.barrierBreakdown
            .filter((item) => item.count >= 5)
            .map((item) => [
              ACCESS_BARRIER_LABELS[item.barrierCode] ?? item.barrierCode,
              item.count,
            ]),
        );
      } else {
        rows.push(["No reportable barrier groups (n < 5)", ""]);
      }

      const csv = `\uFEFF${rows
        .map((row) =>
          row
            .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
            .join(","),
        )
        .join("\r\n")}\r\n`;
      const objectUrl = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `wellbeing-360-anonymized-${new Date()
        .toISOString()
        .slice(0, 10)}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
      setNotice("Anonymized, threshold-filtered CSV downloaded.");
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "Unable to export anonymized metrics.",
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <FeedbackInbox />
      <section className="flex flex-col gap-5 rounded-[2rem] bg-emerald-950 px-6 py-8 text-white sm:px-10 sm:py-10 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold tracking-wide text-emerald-100">
            <BarChart3 size={14} /> AGGREGATE PROGRAM REVIEW
          </p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
            Wellbeing at a glance
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-emerald-100/80">
            Participation and access indicators to help improve campus
            activities over time.
          </p>
        </div>
        <div className="flex flex-col gap-3 self-start sm:flex-row lg:self-auto">
          <div className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 text-xs font-medium text-emerald-50">
            <EyeOff size={16} />
            No linked student identities
          </div>
          <button
            type="button"
            onClick={exportAnonymizedCsv}
            disabled={!metrics || loading || exporting}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-emerald-300 px-4 py-3 text-xs font-bold text-emerald-950 transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileDown size={16} />
            {exporting ? "Preparing CSV…" : "Export Anonymized CSV"}
          </button>
        </div>
      </section>

      <details className="mt-5 overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 marker:hidden [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800">
              <EyeOff size={18} />
            </span>
            <span>
              <span className="block text-sm font-bold text-slate-950">
                Zero-PII &amp; k-Anonymity Audit
              </span>
              <span className="mt-0.5 block text-xs text-slate-500">
                Expand to review the dashboard’s active privacy guarantees
              </span>
            </span>
          </span>
          <span aria-hidden="true" className="text-xl text-emerald-800">
            +
          </span>
        </summary>
        <div className="border-t border-slate-100 px-5 py-5">
          <ul className="grid gap-3 text-sm leading-6 text-slate-600 md:grid-cols-3">
            <li className="rounded-xl bg-[#f7f8f3] p-4">
              <span className="block font-bold text-slate-900">
                n ≥ 5 cohort protection
              </span>
              Category turnout and repeat participation are suppressed below
              five distinct attendees. Barrier slices under five responses are
              combined into “Other” when safe, or omitted.
            </li>
            <li className="rounded-xl bg-[#f7f8f3] p-4">
              <span className="block font-bold text-slate-900">
                Unlinked feedback
              </span>
              Feedback is not linked to student account IDs. Authorized staff
              can read comments, so students are asked not to include identifying
              or sensitive details.
            </li>
            <li className="rounded-xl bg-[#f7f8f3] p-4">
              <span className="block font-bold text-slate-900">
                Non-clinical data scope
              </span>
              No mood scores, mental health scores, or medical diagnoses are
              collected by this platform.
            </li>
          </ul>
          <p className="mt-4 text-xs leading-5 text-slate-500">
            Category turnout uses distinct attendees as its cohort size;
            repeat-participation and barrier outputs also apply their
            n ≥ 5 suppression rules.
          </p>
        </div>
      </details>

      {error && (
        <div role="alert" className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {notice}
        </div>
      )}

      <section aria-label="Program summary metrics" className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={<Activity size={18} />}
          label="Registration-to-attendance"
          value={loading ? "…" : formatPercent(metrics?.registrationToAttendanceRate ?? null)}
          helper="Confirmed registrations with a check-in"
          accent="emerald"
        />
        <KpiCard
          icon={<UsersRound size={18} />}
          label="Repeat participation"
          value={
            loading
              ? "…"
              : metrics?.repeatParticipationRate === null
                ? "Suppressed (n < 5)"
                : formatPercent(metrics?.repeatParticipationRate ?? null)
          }
          helper="Attendees returning for 2+ sessions"
          accent="blue"
        />
        <KpiCard
          icon={<Star size={18} />}
          label="Average rating"
          value={
            loading
              ? "…"
              : metrics?.averageRating === null || metrics?.averageRating === undefined
                ? "—"
                : `${metrics.averageRating.toFixed(1)} / 5`
          }
          helper={`${metrics?.totalFeedbackCount ?? 0} anonymous feedback responses`}
          accent="amber"
        />
        <KpiCard
          icon={<BarChart3 size={18} />}
          label="Sessions & check-ins"
          value={loading ? "…" : `${metrics?.totalSessions ?? 0} / ${metrics?.totalAttended ?? 0}`}
          helper="Activities published / attendance records"
          accent="violet"
        />
      </section>

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Participation
              </p>
              <h2 className="mt-1 text-lg font-semibold text-slate-950">
                Confirmed vs. attended
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Aggregated by activity category.
              </p>
            </div>
            <span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-800">
              <UsersRound size={18} />
            </span>
          </div>
          <div className="mt-5 h-72 w-full">
            {loading ? (
              <div className="h-full animate-pulse rounded-2xl bg-slate-50" />
            ) : hasReportableCategoryData ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={attendanceChartData}
                  margin={{ top: 8, right: 8, left: -18, bottom: 4 }}
                  barGap={5}
                >
                  <CartesianGrid stroke="#e9eee9" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "#64746a", fontSize: 12 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "#94a39a", fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: "#f5f8f4" }}
                    contentStyle={{
                      borderRadius: 14,
                      border: "1px solid #e5e9e4",
                      boxShadow: "0 10px 24px rgba(15, 23, 42, .08)",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
                  <Bar
                    dataKey="confirmed"
                    name="Confirmed"
                    fill="#86a996"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="attended"
                    name="Attended"
                    fill="#17664f"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart label="Category totals are hidden until the distinct-attendee cohort reaches n ≥ 5." />
            )}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                Access & inclusion
              </p>
              <h2 className="mt-1 text-lg font-semibold text-slate-950">
                Reported access barriers
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Small groups are suppressed or combined for privacy.
              </p>
            </div>
            <span className="rounded-xl bg-amber-50 p-2.5 text-amber-800">
              <Activity size={18} />
            </span>
          </div>
          <div className="mt-5 h-72 w-full">
            {loading ? (
              <div className="h-full animate-pulse rounded-2xl bg-slate-50" />
            ) : barrierChartData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={barrierChartData}
                  margin={{ top: 8, right: 8, left: -18, bottom: 4 }}
                >
                  <CartesianGrid stroke="#e9eee9" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    height={54}
                    tick={{ fill: "#64746a", fontSize: 11 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "#94a39a", fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: "#fbf7ef" }}
                    contentStyle={{
                      borderRadius: 14,
                      border: "1px solid #e5e9e4",
                      boxShadow: "0 10px 24px rgba(15, 23, 42, .08)",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Responses"
                    fill="#d39a43"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart label="No reportable barrier data yet." />
            )}
          </div>
        </section>
      </div>

      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4">
        <span className="mt-0.5 text-emerald-800"><EyeOff size={17} /></span>
        <p className="text-xs leading-5 text-slate-500">
          Privacy by design: this dashboard contains aggregated counts and
          averages only. It does not expose student names, email addresses,
          account IDs, or pseudonymous attendance tokens. Small barrier groups
          are suppressed or combined.
        </p>
      </div>
    </main>
  );
}

function KpiCard({
  icon,
  label,
  value,
  helper,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  helper: string;
  accent: "emerald" | "blue" | "amber" | "violet";
}) {
  const accentClasses = {
    emerald: "bg-emerald-50 text-emerald-800",
    blue: "bg-sky-50 text-sky-800",
    amber: "bg-amber-50 text-amber-800",
    violet: "bg-violet-50 text-violet-800",
  };

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <p className="text-sm font-semibold text-slate-500">{label}</p>
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${accentClasses[accent]}`}>
          {icon}
        </span>
      </div>
      <p className={`mt-4 font-semibold tracking-tight text-slate-950 ${value.length > 12 ? "text-lg" : "text-3xl"}`}>
        {value}
      </p>
      <p className="mt-2 text-xs leading-5 text-slate-400">{helper}</p>
    </article>
  );
}

function EmptyChart({ label = "Activity data will appear here as sessions are recorded." }: { label?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-[#fbfcfa] px-5 text-center">
      <BarChart3 size={26} className="text-slate-300" />
      <p className="mt-3 text-sm font-medium text-slate-500">{label}</p>
    </div>
  );
}
