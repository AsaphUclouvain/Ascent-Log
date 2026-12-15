"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/components/layout/AuthProvider";
import { ButtonBusy } from "@/components/ui/Spinner";
import { FormNote, SettingsRow, SettingsSection, buttonClass, inputClass, primaryButtonClass } from "./SettingsSection";

type Note = { ok: boolean; text: string } | null;
const errText = (e: unknown) => (e instanceof Error && e.message) || "Something went wrong. Try again.";

function memberSince(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

function NameRow() {
  const { user, setUser } = useAuth();
  const saved = user?.display_name ?? "";
  const [name, setName] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  useEffect(() => setName(saved), [saved]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      setUser(await api.updateProfile({ display_name: name.trim() || null }));
      setNote({ ok: true, text: "Saved." });
    } catch (err) {
      setNote({ ok: false, text: errText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsRow label="Name" help="Shown in your greeting and the account menu. Leave it empty to use your email." stack>
      <form onSubmit={save} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          aria-label="Name"
          value={name}
          maxLength={80}
          autoComplete="name"
          onChange={(e) => { setName(e.target.value); setNote(null); }}
          className={`${inputClass} sm:max-w-[320px]`}
        />
        <button type="submit" disabled={busy || name.trim() === saved} className={buttonClass}>
          {busy ? <ButtonBusy text="Saving" /> : "Save name"}
        </button>
        <FormNote note={note} />
      </form>
    </SettingsRow>
  );
}

function PasswordRow() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 8) return setNote({ ok: false, text: "Use at least 8 characters for the new password." });
    setBusy(true);
    setNote(null);
    try {
      await api.changePassword({ current_password: current, new_password: next });
      setCurrent("");
      setNext("");
      setOpen(false);
      setNote({ ok: true, text: "Password changed. Your other browsers were signed out." });
    } catch (err) {
      setNote({ ok: false, text: errText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsRow label="Password" help="Changing it signs out every other browser." stack={open}>
      {!open ? (
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button className={buttonClass} onClick={() => { setOpen(true); setNote(null); }}>Change password</button>
          <FormNote note={note} />
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-3 sm:max-w-[360px]">
          <label className="block">
            <span className="text-[13px] text-ink-muted">Current password</span>
            <input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
          <label className="block">
            <span className="text-[13px] text-ink-muted">New password <span className="text-ink-faint">(8+ characters)</span></span>
            <input type="password" required minLength={8} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
          <FormNote note={note} />
          <div className="flex gap-2">
            <button type="submit" disabled={busy || !current || !next} className={primaryButtonClass}>
              {busy ? <ButtonBusy text="Changing" /> : "Change password"}
            </button>
            <button type="button" className={buttonClass} onClick={() => { setOpen(false); setNote(null); setCurrent(""); setNext(""); }}>Cancel</button>
          </div>
        </form>
      )}
    </SettingsRow>
  );
}

function SessionsRow() {
  const { logout } = useAuth();
  const [others, setOthers] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  useEffect(() => {
    api.otherSessions().then((r) => setOthers(r.others)).catch(() => setOthers(null));
  }, []);

  const signOutOthers = async () => {
    setBusy(true);
    setNote(null);
    try {
      setOthers((await api.signOutOthers()).others);
      setNote({ ok: true, text: "Other browsers signed out." });
    } catch (err) {
      setNote({ ok: false, text: errText(err) });
    } finally {
      setBusy(false);
    }
  };

  const help =
    others == null ? "Signed in on this browser." : others === 0 ? "Signed in on this browser only." : `Signed in on this browser and ${others} other ${others === 1 ? "one" : "ones"}.`;
  return (
    <SettingsRow label="Sessions" help={help}>
      <div className="flex flex-col items-start gap-2 sm:items-end">
        <div className="flex flex-wrap gap-2">
          {!!others && (
            <button className={buttonClass} disabled={busy} onClick={signOutOthers}>
              {busy ? <ButtonBusy text="Signing out" /> : "Sign out other browsers"}
            </button>
          )}
          <button className={buttonClass} onClick={() => void logout()}>Sign out</button>
        </div>
        <FormNote note={note} />
      </div>
    </SettingsRow>
  );
}

export default function AccountSection() {
  const { user } = useAuth();
  const since = memberSince(user?.created_at);
  return (
    <SettingsSection id="account" title="Account">
      <SettingsRow label="Email" help={since ? `Member since ${since}` : undefined}>
        <span className="text-[14px] text-ink break-all">{user?.email}</span>
      </SettingsRow>
      <NameRow />
      <PasswordRow />
      <SessionsRow />
    </SettingsSection>
  );
}
