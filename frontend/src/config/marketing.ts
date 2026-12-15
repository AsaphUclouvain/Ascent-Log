/**
 * Every word and number on the marketing site, in one place. Components under
 * components/marketing only lay this out; change the copy, plans or features
 * here. Claims stay inside what the app measures (DECISIONS 62): it checks
 * whether a solve held up on a later retry, and promises no interview result.
 */
import { ROUTES } from "@/lib/routes";

export type IconName = "ladder" | "queue" | "map" | "sketch" | "link" | "gauge" | "calendar" | "history";

export const MARKETING_NAV = [
  { href: "#how", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#pricing", label: "Pricing" },
] as const;

export const CTA = {
  visitor: { href: ROUTES.register, label: "Start your log" },
  visitorSecondary: { href: ROUTES.login, label: "I have an account" },
  member: { href: ROUTES.app, label: "Open app" },
  signIn: { href: ROUTES.login, label: "Sign in" },
  register: { href: ROUTES.register, label: "Create account" },
} as const;

export const HERO = {
  eyebrow: "Interview prep, the second time around",
  titleLead: "You solved it once.",
  titleFollow: "Could you solve it again?",
  lede:
    "Ascent Log is a review log for coding interview practice. Record how much help each problem took, retry it when it comes due, and see which patterns have actually stuck.",
  footnote: "Works next to LeetCode and DataLemur. Keep solving there; keep score here.",
};

/** The hero's picture of the app. Sample data, labelled as such on the page. */
export const HERO_PREVIEW = {
  queueTitle: "Redo queue",
  rows: [
    { title: "Course Schedule", pattern: "Graphs", last: "One hint", tier: 2, due: "Due today", dueNow: true },
    { title: "Coin Change", pattern: "1-D DP", last: "Pattern only", tier: 1, due: "Due today", dueNow: true },
    { title: "Merge Intervals", pattern: "Intervals", last: "Unaided", tier: 0, due: "In 9 days", dueNow: false },
  ],
  ring: { pattern: "Two pointers", mastered: 11, of: 20, caption: "mastered in this ring" },
  /** Fill of each mastery ring, innermost first (1 = complete). */
  rings: [1, 1, 0.55, 0],
};

export const PROBLEM = {
  title: "A solved count says what you finished. It doesn’t say what you kept.",
  body:
    "Problem sites give you the questions and the explanations. What they don’t tell you is whether the graph problem you cracked last month would come back to you today. Ascent Log brings each problem back later and asks you to solve it again, so the answer comes from a real attempt, not a feeling.",
};

export const HOW = {
  eyebrow: "How it works",
  title: "Log it, retry it, see what held.",
  steps: [
    {
      title: "Log how you solved it",
      body: "Paste a LeetCode or DataLemur link and the problem fills itself in. After you solve it, record how much help you needed, plus your notes and code.",
    },
    {
      title: "Retry it when it comes back",
      body: "The more help you needed, the sooner it returns: after reading the solution, in 3 days and again in 10; after one hint, in a week; after an unaided solve, in two weeks. The date is a cue, not a deadline.",
    },
    {
      title: "See which patterns held",
      body: "A problem counts as mastered after repeated, low-help solves. The mastery map shows each pattern filling outward, so you can see where to spend the next hour.",
    },
  ],
  ladderTitle: "The hint ladder, from least to most help",
  ladderNote:
    "Only the first three can count toward mastery. Watching the video or reading the solution still gets logged; it just brings the problem back sooner.",
};

export const FEATURES = {
  eyebrow: "Features",
  title: "Everything you need to review a problem, in one place.",
  items: [
    { icon: "ladder", title: "A five-step hint ladder", body: "Every attempt records the least help you needed: unaided, pattern only, one hint, approach video or full solution." },
    { icon: "queue", title: "Redo queue", body: "One list of what is due. You can open a problem early to practise; the retry is logged once it comes due." },
    { icon: "map", title: "Mastery map", body: "Rings for each pattern, from your first few problems to the full set. Earlier rings stay filled as you move outward." },
    { icon: "sketch", title: "Quick sketches", body: "Draw trees, arrays and arrows next to your notes and drop the drawing straight in, without leaving the page." },
    { icon: "link", title: "Fill in from a link", body: "Title, difficulty, tags and statement come from the problem page. Premium problems ask you to paste instead." },
    { icon: "gauge", title: "Calibration", body: "Rate your confidence before you start, then compare it with the help you really needed." },
    { icon: "calendar", title: "A streak that counts effort", body: "Your streak counts every day you worked on a problem, solved or not." },
    { icon: "history", title: "Notes, code and history", body: "Markdown notes, your code and every earlier try stay with the problem, so you can see how your solution changed." },
  ] satisfies { icon: IconName; title: string; body: string }[],
};

export type Plan = {
  name: string;
  price: string;
  period?: string;
  blurb: string;
  features: string[];
  highlight?: boolean;
};

/** The pricing grid lays out however many plans are listed here. */
const PLANS: Plan[] = [
  {
    name: "Early access",
    price: "Free",
    blurb: "The whole app, for anyone with an account.",
    features: [
      "Unlimited problems and attempts",
      "Redo queue and mastery map",
      "Fill-in from LeetCode and DataLemur links",
      "Notes, code, images and sketches",
      "Calibration and activity history",
      "Download all your data as JSON",
    ],
    highlight: true,
  },
];

export const PRICING = {
  eyebrow: "Pricing",
  title: "Free while it’s in early access.",
  lede: "Ascent Log is being tested with its first users. Everything below is included today.",
  plans: PLANS,
  note: "If paid plans come later, they’ll be listed here before anything changes, and you can always download what you’ve logged.",
};

export const HONEST = {
  eyebrow: "What it measures",
  title: "An honest signal, not a promise.",
  paragraphs: [
    { lead: "Mastered", text: " means you have solved a problem again, recently, with little or no help. It is a useful check on your memory. It is not proof that you will solve every variation in an interview." },
    { lead: "", text: "The schedule is a starting point. You can retry when you have time, even if several problems come due together, and failing a retry is not a mark against you: it is exactly what the log is there to catch." },
  ],
};

export const CLOSING = {
  title: "Find out what you still know.",
  body: "Log your next problem, and Ascent Log will bring it back when it’s time to check.",
};

export const FOOTER = {
  links: [
    { href: "#how", label: "How it works" },
    { href: "#features", label: "Features" },
    { href: "#pricing", label: "Pricing" },
    { href: ROUTES.login, label: "Sign in" },
  ],
};
