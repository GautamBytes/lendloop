import Link from "next/link";
import type { ReactNode } from "react";

export const categoryLabels = {
  "power-tools": "Power tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  other: "Other",
};

type Category = keyof typeof categoryLabels;

export function Arrow() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
    >
      <path
        d="M2.5 8h10m-4-4 4 4-4 4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="LendLoop home">
      <svg
        aria-hidden="true"
        width="34"
        height="34"
        viewBox="0 0 34 34"
        fill="none"
      >
        <rect width="34" height="34" rx="8" fill="currentColor" />
        <path
          d="M9 14.5a5 5 0 0 1 8.2-3.9l2.8 2.4a5 5 0 1 1-6.2 7.8l-1.4-1.2m12.6-.1a5 5 0 0 1-8.2 3.9l-2.8-2.4a5 5 0 1 1 6.2-7.8l1.4 1.2"
          stroke="var(--paper)"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
      </svg>
      LendLoop
    </Link>
  );
}

function Drill() {
  return (
    <>
      <path d="M13 23h49a8 8 0 0 1 8 8v7H51l-7 20H31l4-20H13z" />
      <path d="M10 27H4v8h6m60-6h8v5h-8m-25 10h8m-29-16h18m-18 5h12m-8 25h18l4 6H24z" />
      <path d="M48 24v13m5-12v11m5-9v9" opacity=".6" />
    </>
  );
}

function Spade() {
  return (
    <>
      <path d="m49 14-4-4c-2-2-5-2-7 0l-3 3c-2 2-2 5 0 7l4 4m10-10c2 2 2 5 0 7l-3 3c-2 2-5 2-7 0M44 25 28 43m9-9L25 47m-1-3 10 9-11 12-15 1 1-15 11-12z" />
      <path d="m17 59 8-9m-4 13 7-8" opacity=".6" />
    </>
  );
}

function Pot() {
  return (
    <>
      <path d="M16 32h49l-4 26H20zM12 31h56M25 27c0-7 32-7 32 0M36 21v-5h9v5m20 16h9v8h-11M16 37H8v8h10" />
      <path d="M29 46v7m5-9v9m5-7v7" opacity=".6" />
    </>
  );
}

function Tent() {
  return (
    <>
      <path d="M7 61 39 14l35 47zm32-47v47m0-27-14 27m14-27 15 27m-7-35 17 25M10 56l-4 8m65-8 5 8" />
      <path d="m34 23-14 21m11-3-8 12" opacity=".6" />
    </>
  );
}

function Wrench() {
  return (
    <>
      <path d="M54 13a14 14 0 0 0-19 16L15 51a7 7 0 1 0 10 10l22-22a14 14 0 0 0 16-19l-9 10-7-2-2-7z" />
      <circle cx="20" cy="56" r="2.5" />
      <path d="m29 48 12-12" opacity=".6" />
    </>
  );
}

const drawings: Record<Category, () => ReactNode> = {
  "power-tools": Drill,
  garden: Spade,
  kitchen: Pot,
  camping: Tent,
  other: Wrench,
};

export function ToolDrawing({ category }: { category: Category }) {
  const Drawing = drawings[category];
  return (
    <div className={`tool-art tool-art-${category}`}>
      <svg
        aria-hidden="true"
        viewBox="0 0 82 76"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Drawing />
      </svg>
    </div>
  );
}

export function Workshop() {
  return (
    <svg
      className="workshop"
      aria-hidden="true"
      viewBox="0 0 440 320"
      fill="none"
    >
      <defs>
        <pattern
          id="workshop-dots"
          width="18"
          height="18"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="9" cy="9" r=".85" fill="#426192" fillOpacity=".36" />
        </pattern>
      </defs>
      <path d="M32 38h376v244H32z" fill="url(#workshop-dots)" />
      <path d="M52 58h336v202H52z" stroke="#315689" strokeOpacity=".22" />
      <path
        d="M52 70V58h12m312 0h12v12M52 248v12h12m312 0h12v-12"
        stroke="#315689"
        strokeWidth="1.35"
      />
      <path
        d="M75 232h291M87 240h267"
        stroke="#315689"
        strokeOpacity=".35"
        strokeWidth="1.2"
        strokeDasharray="2 5"
      />
      <g
        stroke="#214674"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g transform="translate(96 81) rotate(-10 41 38) scale(1.24)">
          <Drill />
        </g>
        <g transform="translate(247 66) rotate(15 41 38) scale(1.28)">
          <Spade />
        </g>
        <g transform="translate(171 141) rotate(13 41 38) scale(1.22)">
          <Wrench />
        </g>
      </g>
      <path
        d="M93 82h17m-8.5-8.5v17m225 101h16m-8-8v16"
        stroke="#bf5a2d"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M70 231c50 0 84-18 84-45m214 45c-47 0-68-15-68-35"
        stroke="#315689"
        strokeOpacity=".4"
        strokeDasharray="4 5"
      />
    </svg>
  );
}
