import type { AppTheme } from "../types/models";

function makeBrandAsset(theme: AppTheme) {
  const isPaper = theme === "paper";
  const background = isPaper ? "#f4f6fb" : "#101827";
  const border = isPaper ? "rgba(79,114,205,0.18)" : "rgba(255,255,255,0.08)";
  const text = isPaper ? "#27407d" : "#f3f6ff";
  const accentFrom = isPaper ? "#85a7ff" : "#a8beff";
  const accentTo = isPaper ? "#597ee6" : "#6d8ef5";

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96" fill="none">
      <defs>
        <linearGradient id="g" x1="18" y1="16" x2="76" y2="82" gradientUnits="userSpaceOnUse">
          <stop stop-color="${accentFrom}"/>
          <stop offset="1" stop-color="${accentTo}"/>
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="88" height="88" rx="28" fill="${background}" stroke="${border}"/>
      <rect x="22" y="18" width="52" height="52" rx="20" fill="url(#g)"/>
      <path d="M38 34.5c0-1.38 1.12-2.5 2.5-2.5h15c1.38 0 2.5 1.12 2.5 2.5v15c0 6.9-5.6 12.5-12.5 12.5S33 56.4 33 49.5c0-4.77 2.67-8.92 6.6-11.01.9-.48 1.4-1.33 1.4-2.34v-1.6Z" fill="white" fill-opacity="0.96"/>
      <text x="48" y="82" text-anchor="middle" fill="${text}" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="0.18em">COTTON</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function getBrandAsset(theme: AppTheme) {
  return makeBrandAsset(theme);
}
