"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { clearLocal } from "@/lib/localData";
import { ROUTES } from "@/lib/routes";
import { ButtonBusy } from "@/components/ui/Spinner";
import { FormNote, SettingsRow, SettingsSection, buttonClass, dangerButtonClass, inputClass } from "./SettingsSection";

export default function DeleteAccountSection() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.deleteAccount(password);
      clearLocal("drafts");
      qc.clear();
      window.location.assign(ROUTES.home);
    } catch (err) {
      setError((err instanceof Error && err.message) || "Something went wrong. Try again.");
      setBusy(false);
    }
  };

  return (
    <SettingsSection id="delete" title="Delete account" tone="danger">
      <SettingsRow
        label="Delete your account and everything in it"
        help="Your attempts, notes, images, redo schedule and progress are removed for good. Download your data first if you want a copy."
        stack={open}
      >
        {!open ? (
          <button className={buttonClass} onClick={() => setOpen(true)}>Delete account…</button>
        ) : (
          <form onSubmit={remove} className="grid gap-3 sm:max-w-[360px]">
            <label className="block">
              <span className="text-[13px] text-ink-muted">Type your password to confirm</span>
              <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${inputClass} mt-1`} />
            </label>
            <FormNote note={error ? { ok: false, text: error } : null} />
            <div className="flex gap-2">
              <button type="submit" disabled={busy || !password} className={dangerButtonClass}>
                {busy ? <ButtonBusy text="Deleting" /> : "Delete for good"}
              </button>
              <button type="button" className={buttonClass} onClick={() => { setOpen(false); setPassword(""); setError(null); }}>Cancel</button>
            </div>
          </form>
        )}
      </SettingsRow>
    </SettingsSection>
  );
}
