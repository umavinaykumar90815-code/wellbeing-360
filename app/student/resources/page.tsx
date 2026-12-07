"use client";

import {
  ArrowUpRight,
  BookOpenText,
  HeartHandshake,
  LifeBuoy,
  MapPin,
  PhoneCall,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  RESOURCE_CATEGORIES,
  WELLBEING_RESOURCE_CATEGORY_LABELS,
} from "@/lib/resources";

interface ResourceContactView {
  id: string;
  name: string;
  category: string;
  phoneNumber: string;
  description: string;
  url: string | null;
  displayOrder: number;
  resourceType: "EDUCATIONAL" | "CONTACT";
  nonClinical?: boolean;
  steps?: readonly string[];
}

function telephoneHref(phoneNumber: string) {
  return `tel:${phoneNumber.replace(/[^\d+]/g, "")}`;
}

export default function StudentResourcesPage() {
  const [resources, setResources] = useState<ResourceContactView[]>([]);
  const [category, setCategory] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadResources() {
      try {
        const response = await fetch("/api/resources", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const result = (await response.json()) as
          | ResourceContactView[]
          | { error?: string };

        if (!response.ok || !Array.isArray(result)) {
          throw new Error(
            !Array.isArray(result) && result.error
              ? result.error
              : "Unable to load support resources.",
          );
        }

        if (active) setResources(result);
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load support resources.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadResources();
    return () => {
      active = false;
    };
  }, []);

  const educationalResources = resources.filter(
    (resource) => resource.resourceType === "EDUCATIONAL",
  );
  const urgentContacts = resources.filter(
    (resource) =>
      resource.resourceType === "CONTACT" &&
      (resource.category === "HELPLINE" ||
        resource.category === "EMERGENCY"),
  );
  const campusResources = resources.filter(
    (resource) =>
      resource.resourceType === "CONTACT" &&
      resource.category === "CAMPUS_SUPPORT",
  );

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <section className="rounded-[2rem] bg-[#e7f0e5] px-6 py-8 sm:px-10 sm:py-11">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 text-xs font-bold text-emerald-900">
          <HeartHandshake size={15} />
          SUPPORT & WELLBEING
        </p>
        <div className="mt-4 grid gap-5 md:grid-cols-[1fr_auto] md:items-end">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
              A helpful place to start.
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-600 sm:text-base">
              Explore vetted support contacts and general wellbeing information.
              You can reach out whenever you need to talk or need urgent help.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-900/10 bg-white/80 px-4 py-3 text-xs font-semibold text-emerald-950">
            <ShieldCheck size={17} />
            Private, non-clinical resources
          </div>
        </div>
      </section>

      <section className="mt-9">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-2xl bg-rose-100 text-rose-800">
            <LifeBuoy size={19} />
          </span>
          <div>
            <h2 className="text-xl font-semibold text-slate-950">Real Help Contacts</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Direct campus and national contacts for escalation and support.
            </p>
          </div>
        </div>

        {error && (
          <div role="alert" className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="h-48 animate-pulse rounded-3xl bg-white" />
            <div className="h-48 animate-pulse rounded-3xl bg-white" />
          </div>
        ) : urgentContacts.length ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {urgentContacts.map((resource) => {
              const isEmergency =
                resource.category === "EMERGENCY";

              return (
                <article
                  key={resource.id}
                  className={`relative overflow-hidden rounded-3xl border p-6 ${
                    isEmergency
                      ? "border-rose-200 bg-rose-50"
                      : "border-emerald-200 bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p
                        className={`text-xs font-bold uppercase tracking-wider ${
                          isEmergency ? "text-rose-700" : "text-emerald-800"
                        }`}
                      >
                        {isEmergency ? "Immediate emergency" : "24/7 support"}
                      </p>
                      <h3 className="mt-2 text-xl font-semibold text-slate-950">
                        {resource.name}
                      </h3>
                    </div>
                    <span
                      className={`grid size-11 place-items-center rounded-2xl ${
                        isEmergency
                          ? "bg-rose-100 text-rose-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      <PhoneCall size={19} />
                    </span>
                  </div>
                  <p className="mt-3 max-w-lg text-sm leading-6 text-slate-600">
                    {resource.description}
                  </p>
                  {resource.phoneNumber.split("/").map((number) => (
                    <a
                      key={number}
                      href={telephoneHref(number.trim())}
                      className={`mt-5 mr-2 inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white transition ${
                        isEmergency
                          ? "bg-rose-700 hover:bg-rose-800"
                          : "bg-emerald-800 hover:bg-emerald-900"
                      }`}
                    >
                      Call {number.trim()}
                      <ArrowUpRight size={16} />
                    </a>
                  ))}
                </article>
              );
            })}
          </div>
        ) : !loading ? (
          <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-950">
            Support contact details are not currently available. For immediate
            danger in India, call 112.
          </div>
        ) : null}
      </section>

      <section className="mt-10">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-2xl bg-amber-100 text-amber-800">
            <BookOpenText size={19} />
          </span>
          <div>
            <h2 className="text-xl font-semibold text-slate-950">
              Campus & wellbeing resources
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              General guidance and campus support contacts.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="mt-5 h-32 animate-pulse rounded-3xl bg-white" />
        ) : campusResources.length ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {campusResources.map((resource) => (
              <article
                key={resource.id}
                className="rounded-3xl border border-slate-200 bg-white p-5"
              >
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800">
                    <MapPin size={18} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-950">{resource.name}</h3>
                    <p className="mt-1 text-sm leading-6 text-slate-500">
                      {resource.description}
                    </p>
                    {resource.phoneNumber && (
                      <a
                        href={telephoneHref(resource.phoneNumber)}
                        className="mt-3 inline-flex font-semibold text-emerald-800 hover:text-emerald-950"
                      >
                        {resource.phoneNumber}
                      </a>
                    )}
                    {resource.url && (
                      <a
                        href={resource.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-emerald-800 hover:text-emerald-950"
                      >
                        Open resource <ArrowUpRight size={14} />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : !loading ? (
          <div className="mt-5 rounded-3xl border border-dashed border-slate-300 bg-white p-6">
            <p className="font-semibold text-slate-800">
              Campus counselling cell details are not configured yet.
            </p>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              Please contact your campus student support office for local
              counselling information. No campus phone number is published here
              until verified contact details are added.
            </p>
          </div>
        ) : null}
      </section>

      <section className="mt-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Non-clinical educational support
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-slate-950">
              Resource Library
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Practical ideas for everyday study and campus routines.
            </p>
          </div>
          <label className="text-sm font-semibold text-slate-700">
            Filter by topic
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="ml-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
            >
              <option value="ALL">All topics</option>
              {RESOURCE_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {WELLBEING_RESOURCE_CATEGORY_LABELS[item]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {loading ? (
          <div className="mt-5 h-32 animate-pulse rounded-3xl bg-white" />
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {educationalResources
              .filter(
                (resource) =>
                  category === "ALL" || resource.category === category,
              )
              .map((resource) => (
                <article
                  key={resource.id}
                  className="rounded-3xl border border-slate-200 bg-white p-5"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    {WELLBEING_RESOURCE_CATEGORY_LABELS[
                      resource.category as keyof typeof WELLBEING_RESOURCE_CATEGORY_LABELS
                    ]}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-slate-950">
                    {resource.name}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {resource.description}
                  </p>
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600">
                    {resource.steps?.map((step) => <li key={step}>{step}</li>)}
                  </ul>
                  <p className="mt-4 text-xs font-medium text-slate-500">
                    General educational support only; not clinical advice.
                  </p>
                </article>
              ))}
          </div>
        )}
      </section>

      <p className="mt-10 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-xs leading-5 text-slate-500">
        These resources are informational and do not replace professional
        medical or mental health care. If you feel unsafe or need urgent help,
        contact local emergency services.
      </p>
    </main>
  );
}
