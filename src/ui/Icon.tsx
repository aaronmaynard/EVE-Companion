import type { ReactNode } from "react";

export type IconName = "brand" | "wallet" | "industry" | "characters" | "notifications" | "settings";

const shapes: Record<IconName, ReactNode> = {
  brand: (
    <>
      <path d="M4 5h16M4 12h10M4 19h16" />
      <path d="m16 9 4 3-4 3" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 6.5h15a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-12a2 2 0 0 1 2-2h13" />
      <path d="M16 13h5M4 8.5h15" />
      <circle cx="16" cy="13" r="0.8" />
    </>
  ),
  industry: (
    <>
      <path d="M4 20V9l6 3V9l6 3V5h4v15z" />
      <path d="M7 16h1M12 16h1M17 16h1M17 8h1" />
    </>
  ),
  characters: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  notifications: (
    <>
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  settings: (
    <>
      <path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.5 1.5m9 9L18 18m0-12-1.5 1.5m-9 9L6 18" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" />
    </>
  ),
};

interface IconProps {
  name: IconName;
  className?: string;
}

export function Icon({ name, className }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      focusable="false"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {shapes[name]}
    </svg>
  );
}
