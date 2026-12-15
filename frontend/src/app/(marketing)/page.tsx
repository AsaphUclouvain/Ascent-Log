import type { Metadata } from "next";
import { SITE } from "@/config/site";
import Hero from "@/components/marketing/Hero";
import Statement from "@/components/marketing/Statement";
import HowItWorks from "@/components/marketing/HowItWorks";
import Features from "@/components/marketing/Features";
import Pricing from "@/components/marketing/Pricing";
import Honest from "@/components/marketing/Honest";
import ClosingCta from "@/components/marketing/ClosingCta";

export const metadata: Metadata = { title: { absolute: `${SITE.name} — ${SITE.tagline}` } };

/** The product homepage. Sections are in components/marketing; their words in config/marketing.ts. */
export default function HomePage() {
  return (
    <>
      <Hero />
      <Statement />
      <HowItWorks />
      <Features />
      <Pricing />
      <Honest />
      <ClosingCta />
    </>
  );
}
