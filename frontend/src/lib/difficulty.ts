/** Problem difficulties and their colours, shared by every page that shows them. */
export const DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_FILL: Record<Difficulty, string> = {
  Easy: "var(--success)",
  Medium: "var(--warn)",
  Hard: "var(--danger)",
};

/** Text colour class for a difficulty label; unknown labels stay muted. */
export const DIFF_COLOR: Record<string, string> = {
  Easy: "text-success",
  Medium: "text-warn",
  Hard: "text-danger",
};
