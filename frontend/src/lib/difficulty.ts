/** Problem difficulties and their colours, shared by every page that shows them. */
export const DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_HEX: Record<Difficulty, string> = {
  Easy: "#1A7F37",
  Medium: "#BF8700",
  Hard: "#CF222E",
};

/** Text colour class for a difficulty label; unknown labels stay muted. */
export const DIFF_COLOR: Record<string, string> = {
  Easy: "text-[#1A7F37]",
  Medium: "text-[#BF8700]",
  Hard: "text-[#CF222E]",
};
