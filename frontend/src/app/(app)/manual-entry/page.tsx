import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/routes";

/** Old address of the Add Problem page, kept so saved links still land on it. */
export default function OldManualEntryPage() {
  redirect(ROUTES.addProblem);
}
