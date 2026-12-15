import { redirect } from "next/navigation";

/** Old address of the Add Problem page, kept so saved links still land on it. */
export default function OldManualEntryPage() {
  redirect("/problems/add");
}
