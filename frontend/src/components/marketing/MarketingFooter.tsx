import Link from "next/link";
import Logo from "@/components/ui/Logo";
import { FOOTER } from "@/config/marketing";

export default function MarketingFooter() {
  return (
    <footer className="mk-footer">
      <div className="mk-container mk-footer-inner">
        <Logo size={22} />
        <nav aria-label="Footer">
          {FOOTER.links.map((l) =>
            l.href.startsWith("#") ? <a key={l.href} href={l.href}>{l.label}</a> : <Link key={l.href} href={l.href}>{l.label}</Link>,
          )}
        </nav>
      </div>
    </footer>
  );
}
