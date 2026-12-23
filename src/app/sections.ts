export const sections = [
  {
    label: "Wallet",
    path: "/wallet",
    icon: "wallet",
    description: "Character and corporation balances and wallet journal entries returned by ESI.",
  },
  {
    label: "Industry",
    path: "/industry",
    icon: "industry",
    description: "Industry jobs, courier contracts, mining, and planetary data returned by ESI.",
  },
  {
    label: "Characters",
    path: "/characters",
    icon: "characters",
    description: "Connect characters with EVE SSO to view their live skill totals.",
  },
  {
    label: "Notifications",
    path: "/notifications",
    icon: "notifications",
    description: "Live notifications are unavailable until a supported ESI alert source is added.",
  },
  {
    label: "Settings",
    path: "/settings",
    icon: "settings",
    description: "Read-only connection information and local notification data reset.",
  },
] as const;

export type Section = (typeof sections)[number];
