import Link from "next/link";
import Logo from "@/components/ui/Logo";
import { MARKETING_NAV } from "@/config/marketing";
import { ROUTES } from "@/lib/routes";
import AuthCta from "./AuthCta";

export default function MarketingHeader() {
  return (
    <header className="mk-header">
      <div className="mk-container mk-header-inner">
        <Link href={ROUTES.home} aria-label="Ascent Log home" className="shrink-0"><Logo /></Link>
        <nav aria-label="Sections" className="mk-header-nav">
          {MARKETING_NAV.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
        </nav>
        <div className="mk-header-actions"><AuthCta variant="header" /></div>
      </div>
    </header>
  );
}
