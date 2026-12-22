export const sections = [
  {
    label: "Wallet",
    path: "/wallet",
    icon: "wallet",
    description: "Wallet balances, journal history, and filters are planned for later milestones.",
  },
  {
    label: "Industry",
    path: "/industry",
    icon: "industry",
    description: "Industry jobs, courier contracts, mining, and planetary industry are planned.",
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
    description: "App-generated alerts are planned for a later milestone.",
  },
  {
    label: "Settings",
    path: "/settings",
    icon: "settings",
    description: "Character settings, alert preferences, and data reset are planned.",
  },
] as const;

export type Section = (typeof sections)[number];
