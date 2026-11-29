import { Suspense } from "react";
import { packages } from "@/content/packages";
import { quoteCopy } from "@/content/quote";
import { QuoteChat } from "@/components/quote/QuoteChat";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ ...quoteCopy.seo, path: "/quote" });

export default function QuotePage() {
  return (
    // The chat reads ?segment, ?employee and ?ask, so it renders on the client.
    <Suspense fallback={<div className="min-h-[calc(100dvh-88px)]" aria-busy="true" />}>
      <QuoteChat packageNames={Object.fromEntries(packages.map((p) => [p.slug, p.name]))} />
    </Suspense>
  );
}
