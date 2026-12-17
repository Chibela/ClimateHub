import type { Media, Topic } from "../types";

/**
 * Seed content for the mock backend (VITE_FEED_SOURCE=mock, or when
 * Supabase isn't configured). Images are generated SVG placeholders, so
 * the alt text says exactly what they show.
 */

function placeholder(label: string, sky: [string, string], land: string): Media {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>
<rect width="1200" height="900" fill="url(#s)"/>
<circle cx="930" cy="230" r="90" fill="#fff6d5" fill-opacity="0.85"/>
<path d="M0 640 C 220 540 420 600 620 560 S 1000 500 1200 580 V900 H0Z" fill="${land}" fill-opacity="0.55"/>
<path d="M0 720 C 260 650 520 720 760 680 S 1080 640 1200 690 V900 H0Z" fill="${land}"/>
<text x="600" y="430" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="58" font-weight="600" fill="#ffffff" text-anchor="middle">${label}</text>
</svg>`;
  return {
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    alt: `Placeholder illustration: ${label.toLowerCase()}`,
  };
}

export interface SeedComment {
  alias: string;
  text: string;
  minutesAgo: number;
  likeCount: number;
}

export interface SeedPost {
  alias: string;
  topic: Topic | null;
  text: string;
  media: Media[];
  minutesAgo: number;
  likeCount: number;
  comments: SeedComment[];
}

const H = 60;
const D = 24 * H;

export const SEED_POSTS: SeedPost[] = [
  {
    alias: "Anonymous Fern",
    topic: "Cleanup",
    text:
      "Beach cleanup this morning: 40 volunteers and 112 kg of litter in under three hours! 🌊\n\n" +
      "Most of it was bottle caps, food wrappers and a worrying amount of fishing line. " +
      "We sorted everything on site and about a third is going to recycling. " +
      "Huge thanks to the café on the corner for the free coffee. Next one is on the 21st, bring gloves and a reusable bottle. " +
      "#cleanup #oceans",
    media: [
      placeholder("Beach cleanup crew", ["#7cc4e4", "#d7eef7"], "#e4c98f"),
      placeholder("112 kg of sorted litter", ["#8fd0b4", "#e3f4ec"], "#5e8f6c"),
    ],
    minutesAgo: 2 * H,
    likeCount: 1284,
    comments: [
      { alias: "Anonymous Heron", text: "Amazing turnout! Count me in for the 21st.", minutesAgo: 90, likeCount: 12 },
      { alias: "Anonymous Pebble", text: "Fishing line is the worst for birds. Thank you for picking it up.", minutesAgo: 70, likeCount: 8 },
      { alias: "Anonymous Tide", text: "Which beach was this? I'd love to join next time.", minutesAgo: 25, likeCount: 2 },
    ],
  },
  {
    alias: "Anonymous Cedar",
    topic: "Solar",
    text:
      "Our rooftop panels just passed their first year: 4,180 kWh generated, roughly 70% of what the house used. " +
      "Payback looks like about 6 years at current prices. Happy to answer questions if you're thinking about it. #solar #energy",
    media: [placeholder("Rooftop solar panels", ["#f6c56b", "#fde9c2"], "#4f7a5b")],
    minutesAgo: 5 * H,
    likeCount: 863,
    comments: [
      { alias: "Anonymous Wren", text: "Did you add a battery or is it grid-tied only?", minutesAgo: 4 * H, likeCount: 5 },
      { alias: "Anonymous Cedar", text: "Grid-tied for now, battery is next year's project!", minutesAgo: 3 * H, likeCount: 9 },
    ],
  },
  {
    alias: "Anonymous Clover",
    topic: "Recycling",
    text:
      "PSA: pizza boxes with grease stains usually can't be recycled, but the clean lid can. Tear it off and compost the rest if you can. ♻️ #recycling #tips",
    media: [],
    minutesAgo: 9 * H,
    likeCount: 15600,
    comments: [
      { alias: "Anonymous Moss", text: "I've been doing this wrong for years 😅", minutesAgo: 8 * H, likeCount: 41 },
    ],
  },
  {
    alias: "Anonymous Willow",
    topic: "Trees",
    text:
      "Planted 250 native saplings along the river with the school eco club today. The kids named every tenth one. 🌱 " +
      "We'll be back in spring to check survival rates and replace any that didn't make it. #treeplanting #biodiversity",
    media: [
      placeholder("Saplings by the river", ["#a8d8a0", "#eef8e8"], "#3f7d4e"),
      placeholder("Eco club planting day", ["#9ccfe0", "#e9f5f8"], "#4c8a59"),
      placeholder("Row of new trees", ["#c3e3a3", "#f3f9ea"], "#2d7a4a"),
    ],
    minutesAgo: 1 * D,
    likeCount: 4210,
    comments: [],
  },
  {
    alias: "Anonymous Kestrel",
    topic: "Transport",
    text:
      "Week 3 of cycling to work instead of driving. That's 38 km of driving saved a day, and I sleep better. " +
      "The hardest part is rainy mornings. Anyone have tips for gear that actually keeps you dry? #transport #cycling",
    media: [],
    minutesAgo: 2 * D,
    likeCount: 312,
    comments: [
      { alias: "Anonymous Otter", text: "Fenders first, then a proper rain jacket. Fenders make the biggest difference.", minutesAgo: 2 * D - 60, likeCount: 14 },
      { alias: "Anonymous Lynx", text: "Waterproof overshoes changed my life.", minutesAgo: 2 * D - 120, likeCount: 6 },
      { alias: "Anonymous Robin", text: "Keep a spare pair of socks at work!", minutesAgo: 2 * D - 200, likeCount: 11 },
      { alias: "Anonymous Sage", text: "Proud of you, week 3 is when it becomes a habit.", minutesAgo: 1 * D, likeCount: 3 },
    ],
  },
  {
    alias: "Anonymous Juniper",
    topic: "Food",
    text: "Community garden harvest! Tomatoes, beans and far too many courgettes. Free to anyone who stops by on Saturday. 🍅 #food #gardening",
    media: [placeholder("Community garden harvest", ["#f1a66b", "#fbe3cc"], "#5f8a3a")],
    minutesAgo: 3 * D,
    likeCount: 977,
    comments: [
      { alias: "Anonymous Acorn", text: "There's no such thing as too many courgettes. (There is.)", minutesAgo: 3 * D - 30, likeCount: 22 },
    ],
  },
  {
    alias: "Anonymous Sparrow",
    topic: null,
    text: "Does anyone know if the city e-waste drop-off takes old phone chargers and cables? #recycling",
    media: [],
    minutesAgo: 5 * D,
    likeCount: 48,
    comments: [
      { alias: "Anonymous Birch", text: "Yes! Cables, chargers and small electronics all go in the same bin.", minutesAgo: 5 * D - 45, likeCount: 7 },
    ],
  },
  {
    alias: "Anonymous Meadow",
    topic: "Cleanup",
    text:
      "Thanks to everyone who joined the park cleanup yesterday. 23 bags, one shopping cart and a surprising number of tennis balls. 🎾 #cleanup",
    media: [],
    minutesAgo: 9 * D,
    likeCount: 2045,
    comments: [],
  },
  {
    alias: "Anonymous Aspen",
    topic: "Solar",
    text:
      "Built a small solar charging station for the library study room with some leftover panels. It charges six phones at once on a sunny day. #solar #diy",
    media: [placeholder("Solar charging station", ["#ffd37a", "#fff3d6"], "#7a6a4f")],
    minutesAgo: 3 * 7 * D,
    likeCount: 156000,
    comments: [
      { alias: "Anonymous Ember", text: "Would love a parts list!", minutesAgo: 3 * 7 * D - 100, likeCount: 310 },
      { alias: "Anonymous Coral", text: "This should be in every library.", minutesAgo: 3 * 7 * D - 300, likeCount: 120 },
    ],
  },
  {
    alias: "Anonymous Thistle",
    topic: "Trees",
    text: "Fun fact: a mature tree can take in around 20 kg of CO₂ a year, and its shade can cut nearby cooling costs too. 🌳 #treeplanting #facts",
    media: [],
    minutesAgo: 8 * 7 * D,
    likeCount: 5320,
    comments: [],
  },
];

/** Aliases the mock treats as already taken by someone else. */
export const MOCK_TAKEN_ALIASES = ["Eco Warrior", "Green Thumb"];

export const MOCK_ALIASES = [
  "Anonymous Fern", "Anonymous Moss", "Anonymous Willow", "Anonymous Cedar", "Anonymous Maple",
  "Anonymous Birch", "Anonymous Clover", "Anonymous Heron", "Anonymous Otter", "Anonymous Wren",
];
