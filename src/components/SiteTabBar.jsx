import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import MeniscusTabBar from "@/components/ui/meniscus-liquid-tab-bar";

// The site's main navigation as a liquid tab bar, used in two places:
//   placement="top"    in the header on PC (the bead hangs below the header)
//   placement="bottom" pinned to the bottom of the screen on phones
// Same five destinations as before; bead colours follow the nature palette.
const TABS = [
  {
    label: "Home",
    path: "/",
    accent: "#a8e6a1", // leaf
    icon: (
      <>
        <path d="M3.5 10.6 12 3.9l8.5 6.7" />
        <path d="M5.7 9.2v9.1a1.6 1.6 0 0 0 1.6 1.6h9.4a1.6 1.6 0 0 0 1.6-1.6V9.2" />
        <path d="M9.9 19.9v-4.8a1.2 1.2 0 0 1 1.2-1.2h1.8a1.2 1.2 0 0 1 1.2 1.2v4.8" />
      </>
    ),
  },
  {
    label: "Community",
    path: "/community",
    accent: "#7fd6c2", // teal
    icon: (
      <>
        <circle cx="9" cy="8.4" r="3.2" />
        <path d="M3.2 19.6a5.8 5.8 0 0 1 11.6 0" />
        <path d="M15.3 5.4a3.2 3.2 0 0 1 0 6.1" />
        <path d="M17.6 14.3a5.8 5.8 0 0 1 3.2 5.3" />
      </>
    ),
  },
  {
    label: "Create",
    path: "/create",
    accent: "#c9f24a", // lime: the main call to action
    icon: (
      <>
        <rect x="3.8" y="3.8" width="16.4" height="16.4" rx="4.2" />
        <path d="M12 8.2v7.6M8.2 12h7.6" />
      </>
    ),
  },
  {
    label: "Learn",
    path: "/flashcards",
    accent: "#ffd166", // sun
    icon: (
      <>
        <rect x="3.5" y="7.2" width="13" height="12.8" rx="2.2" />
        <path d="M7.5 7.2V5.8A1.8 1.8 0 0 1 9.3 4h9.4a1.8 1.8 0 0 1 1.8 1.8v9.4a1.8 1.8 0 0 1-1.8 1.8h-2.2" />
        <path d="M6.8 12.3h6.4M6.8 15.5h4.2" />
      </>
    ),
  },
  {
    label: "Quiz",
    path: "/quiz",
    accent: "#8ecdf0", // sky / water
    icon: (
      <>
        <circle cx="12" cy="12" r="8.6" />
        <path d="M9.6 9.6a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7" />
        <path d="M12 17.2h.01" />
      </>
    ),
  },
];

// Plate and icon colours from the site palette (styles.css :root).
const SITE_PALETTE = {
  plateHi: "#ffffff",
  plateLo: "#f3f7f4", // --color-bg-secondary
  iconOff: "#6b7e7a", // --color-text-muted
  iconOn: "#1a2e2a", // --color-text-dark
  shadow: "rgba(26,46,42,.14)",
  cast: "rgba(26,46,42,.26)",
};

// Which tab a URL belongs to (posts live under Community).
function tabIndexFor(pathname) {
  if (pathname.startsWith("/community") || pathname.startsWith("/post/")) return 1;
  if (pathname.startsWith("/create")) return 2;
  if (pathname.startsWith("/flashcards")) return 3;
  if (pathname.startsWith("/quiz")) return 4;
  return 0;
}

export default function SiteTabBar({ placement = "bottom" }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const inHeader = placement === "top";

  return (
    // data-hero-ignore: touches here are for the tab bar, not the landing
    // page's swipe-to-expand hero.
    <nav
      className={inHeader ? "navbar-tabbar" : "mobile-tabbar"}
      aria-label="Primary"
      data-hero-ignore
    >
      <MeniscusTabBar
        placement={placement}
        items={TABS}
        value={tabIndexFor(pathname)}
        onChange={(i) => {
          if (TABS[i].path !== pathname) navigate(TABS[i].path);
        }}
        theme="light"
        palette={SITE_PALETTE}
        height={inHeader ? 58 : 68}
        ariaLabel="Site sections"
      />
    </nav>
  );
}
