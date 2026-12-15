"use client";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { ENDPOINTS, apiUrl } from "@/config/api";
import { clearLocal, countLocal, type LocalGroup } from "@/lib/localData";
import { SettingsRow, SettingsSection, buttonClass } from "./SettingsSection";

function LocalRow({ group, label, help, action }: { group: LocalGroup; label: string; help: string; action: string }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => setCount(countLocal(group)), [group]);
  const clear = () => {
    clearLocal(group);
    setCount(countLocal(group));
  };
  return (
    <SettingsRow label={label} help={count === 0 ? `${help} Nothing saved right now.` : help}>
      <button className={buttonClass} disabled={!count} onClick={clear}>{count === 0 ? "Nothing to clear" : action}</button>
    </SettingsRow>
  );
}

export default function DataSection() {
  return (
    <SettingsSection id="data" title="Your data" description="Your attempts are stored on the server. Drafts and layout stay in this browser until you save or clear them.">
      <SettingsRow label="Export" help="Every attempt, its notes and code, your redo schedule and practice days, as one JSON file.">
        <a href={apiUrl(ENDPOINTS.account.export)} download className={buttonClass}>
          <Download className="w-4 h-4" aria-hidden /> Download JSON
        </a>
      </SettingsRow>
      <LocalRow
        group="drafts"
        label="Unsaved drafts"
        help="The session in progress, the Add Problem form and the last sketch."
        action="Clear drafts"
      />
      <LocalRow group="layout" label="Session layout" help="Pane sizes you dragged on the Session page." action="Reset layout" />
    </SettingsSection>
  );
}
