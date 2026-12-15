import "@/components/marketing/marketing.css";
import MarketingHeader from "@/components/marketing/MarketingHeader";
import MarketingFooter from "@/components/marketing/MarketingFooter";

/**
 * The marketing site's frame. It shares no pages or layout with the app
 * (app/(app)); the two meet only through the links in config/marketing.ts.
 */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mk">
      <MarketingHeader />
      <main>{children}</main>
      <MarketingFooter />
    </div>
  );
}
