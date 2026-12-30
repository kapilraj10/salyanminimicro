import { Suspense } from "react";
import { PageShell } from "@/components/shared/PageShell";
import { SearchResults } from "./SearchResults";

export const metadata = { title: "Search trips — Salyan Mini Micro" };

export default function SearchPage() {
  return (
    <PageShell journey>
      <Suspense>
        <SearchResults />
      </Suspense>
    </PageShell>
  );
}
