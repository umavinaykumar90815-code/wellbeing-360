"use client";

import Image from "next/image";
import { useState } from "react";

interface PostureVisualProps {
  mediaSlug: string;
  title: string;
  cue: string;
}

export default function PostureVisual({
  mediaSlug,
  title,
  cue,
}: PostureVisualProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <figure className="overflow-hidden rounded-3xl border border-emerald-950/10 bg-[#f0f5eb]">
      <div className="relative aspect-[4/3] min-h-56">
        {!imageFailed ? (
          <Image
            src={`/poses/${mediaSlug}.jpg`}
            alt={`${title} posture`}
            fill
            sizes="(max-width: 768px) 100vw, 42vw"
            unoptimized
            onError={() => setImageFailed(true)}
            className="object-cover"
          />
        ) : (
          <div
            role="img"
            aria-label={`${title}: ${cue}`}
            className="absolute inset-0 grid place-items-center bg-gradient-to-br from-emerald-50 via-[#f2f4e8] to-amber-50 p-6"
          >
            <svg
              viewBox="0 0 320 230"
              className="h-full max-h-56 w-full max-w-sm"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path d="M25 195H295" stroke="#C9D8C8" strokeWidth="3" strokeLinecap="round" />
              <circle cx="158" cy="50" r="20" fill="#D6A878" />
              <path d="M158 73V137" stroke="#1B6651" strokeWidth="14" strokeLinecap="round" />
              <path d="M151 91L103 119L73 100" stroke="#1B6651" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M165 91L211 111L244 85" stroke="#1B6651" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M154 136L124 185" stroke="#1B6651" strokeWidth="13" strokeLinecap="round" />
              <path d="M164 136L197 184" stroke="#1B6651" strokeWidth="13" strokeLinecap="round" />
              <circle cx="73" cy="100" r="5" fill="#D6A878" />
              <circle cx="244" cy="85" r="5" fill="#D6A878" />
              <circle cx="124" cy="185" r="5" fill="#D6A878" />
              <circle cx="197" cy="184" r="5" fill="#D6A878" />
              <path d="M53 73C64 57 81 49 98 50" stroke="#D8A34B" strokeWidth="3" strokeDasharray="5 7" strokeLinecap="round" />
              <path d="M220 53C242 50 259 60 270 77" stroke="#D8A34B" strokeWidth="3" strokeDasharray="5 7" strokeLinecap="round" />
            </svg>
            <span className="absolute bottom-4 rounded-full border border-emerald-900/10 bg-white/80 px-3 py-1 text-xs font-semibold text-emerald-900">
              Illustration guide
            </span>
          </div>
        )}
      </div>
      <figcaption className="border-t border-emerald-950/10 bg-white/70 px-5 py-4">
        <p className="text-sm font-bold text-slate-900">{title}</p>
        <p className="mt-1 text-sm leading-6 text-slate-600">{cue}</p>
      </figcaption>
    </figure>
  );
}
