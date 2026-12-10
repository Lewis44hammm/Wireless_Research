import type { CSSProperties } from "react";
const paths: Record<string, string> = {
  dashboard: "M3 3h7v8H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 15h7v6H3z",
  papers: "M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h6",
  digest: "M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1z M12 6v14",
  trends: "M3 18l6-7 4 3 8-10 M15 4h6v6",
  repro: "M9 3h6 M10 3v6l-6 10q-1 2 2 2h12q3 0 2-2L14 9V3 M7 15h10",
  library: "M6 3h12v18l-6-4-6 4z",
  baseline: "M4 20V9h4v11z M10 20V3h4v17z M16 20v-8h4v8z",
  moon: "M20 15A8.5 8.5 0 019 4a8.5 8.5 0 1011 11z",
  sun: "M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2 M16 12a4 4 0 11-8 0 4 4 0 018 0",
  search: "M15 15l5 5 M17 10a7 7 0 11-14 0 7 7 0 0114 0",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  ext: "M8 16L20 4 M12 4h8v8",
  clock: "M21 12a9 9 0 11-18 0 9 9 0 0118 0 M12 6v6l4 2",
  menu: "M3 6h18 M3 12h18 M3 18h18",
  star: "M12 3l2.7 5.6 6.2.9-4.5 4.4 1.1 6.1-5.5-2.9-5.5 2.9 1.1-6.1-4.5-4.4 6.2-.9z",
  stack: "M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  code: "M8 6l-6 6 6 6 M16 6l6 6-6 6 M14 4l-4 16",
  pulse: "M2 12h5l3-8 4 16 3-8h5",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  check: "M4 12l5 5L20 6",
  close: "M5 5l14 14 M5 19L19 5",
  calendar: "M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16",
  filter: "M3 6h18 M7 12h10 M10 18h4",
  rss: "M4 5a15 15 0 0115 15 M4 11a9 9 0 019 9 M6 18a1 1 0 11-2 0 1 1 0 012 0",
  download: "M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5",
};
export function Icon({
  name,
  size = 18,
  style,
}: {
  name: string;
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Mark() {
  return (
    <svg viewBox="0 0 44 44" width="40" height="40" aria-hidden="true">
      <rect width="44" height="44" rx="12" fill="#007e65" />
      <g fill="none" stroke="#c3f6de" strokeWidth="1.4">
        <circle cx="22" cy="22" r="14" />
        <circle cx="22" cy="22" r="9" />
        <circle cx="22" cy="22" r="3" />
      </g>
      <path d="M22 22L35 9" stroke="#b2ff80" strokeWidth="2.3" />
      <circle cx="31" cy="13" r="2.5" fill="#ceff9f" />
    </svg>
  );
}
export function SignalArt() {
  return (
    <svg className="signal-art" viewBox="0 0 360 240" aria-hidden="true">
      <defs>
        <pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="#8feac2" opacity=".23" />
        </pattern>
        <radialGradient id="halo">
          <stop stopColor="#22bf83" stopOpacity=".27" />
          <stop offset="1" stopColor="#22bf83" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sweep" x2="1" y2=".2">
          <stop stopColor="#4bd69c" stopOpacity="0" />
          <stop offset="1" stopColor="#64e9a8" stopOpacity=".38" />
        </linearGradient>
      </defs>
      <rect width="360" height="240" fill="url(#grid)" />
      <circle cx="209" cy="126" r="125" fill="url(#halo)" />
      <g transform="translate(209 126)">
        <g fill="none" stroke="#6fca9e" strokeWidth=".8">
          {[22, 46, 70, 94, 116].map((r) => (
            <circle
              key={r}
              r={r}
              opacity={r === 94 ? 0.7 : 0.35}
              strokeDasharray={r === 116 ? "2 5" : undefined}
            />
          ))}
          <path
            d="M-127 0h254 M0 -120v240 M-84 -84L84 84 M-84 84L84 -84"
            opacity=".3"
          />
        </g>
        <path d="M0 0L18 -93A95 95 0 0 1 83 -46Z" fill="url(#sweep)" />
        <path d="M0 0L84 -46" stroke="#a7fcb0" strokeWidth="1.4" />
        {[
          [63, -35],
          [-51, 42],
          [-31, -64],
          [43, 54],
        ].map(([x, y]) => (
          <g key={x}>
            <circle cx={x} cy={y} r="8" fill="#87f0a8" opacity=".13" />
            <circle cx={x} cy={y} r="3" fill="#a8f5ad" />
          </g>
        ))}
        <circle r="3" fill="#d3ffd5" />
      </g>
    </svg>
  );
}
