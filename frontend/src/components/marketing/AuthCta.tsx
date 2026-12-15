"use client";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/components/layout/AuthProvider";
import { CTA } from "@/config/marketing";

type Variant = "header" | "hero" | "closing" | "plan";

/**
 * The marketing site's only link into the app. Signed-in visitors get "Open
 * app"; everyone else gets sign-up (and, in the header and hero, sign-in).
 * While the session is checked it holds the button's space, so nothing jumps.
 */
export default function AuthCta({ variant }: { variant: Variant }) {
  const { user, loading } = useAuth();
  const size = variant === "header" ? "mk-btn-sm" : "";
  const main = variant === "closing" ? "mk-btn-primary" : variant === "header" ? "mk-btn-ink" : "mk-btn-primary";

  if (loading) {
    return <span className={`mk-btn ${size} skeleton-bone`} style={{ minWidth: variant === "header" ? "7.5rem" : "11rem" }} aria-hidden>&nbsp;</span>;
  }
  if (user) {
    return (
      <Link href={CTA.member.href} className={`mk-btn ${main} ${size}`}>
        {CTA.member.label} <ArrowRight className="w-[1.05em] h-[1.05em]" aria-hidden />
      </Link>
    );
  }
  if (variant === "header") {
    return (
      <>
        <Link href={CTA.signIn.href} className="mk-btn mk-btn-ghost mk-btn-sm">{CTA.signIn.label}</Link>
        <Link href={CTA.register.href} className="mk-btn mk-btn-ink mk-btn-sm">{CTA.register.label}</Link>
      </>
    );
  }
  return (
    <>
      <Link href={CTA.visitor.href} className={`mk-btn ${main}`}>
        {CTA.visitor.label} <ArrowRight className="w-[1.05em] h-[1.05em]" aria-hidden />
      </Link>
      {variant === "hero" && (
        <Link href={CTA.visitorSecondary.href} className="mk-btn mk-btn-ghost">{CTA.visitorSecondary.label}</Link>
      )}
    </>
  );
}
