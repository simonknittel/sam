import { requireAuthenticationPage } from "@/modules/auth/server";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { SearchResultFilters } from "@/modules/search/components/SearchResultFilters";
import { SearchResults } from "@/modules/search/components/SearchResults";

export default async function Page({ searchParams }: PageProps<"/app/search">) {
  await requireAuthenticationPage("/app/search");

  return (
    <SidebarLayout
      sidebar={<SearchResultFilters />}
      mobileToggleLabel="Suchbegriff und Filter"
      isSticky
    >
      <SuspenseWithErrorBoundaryTile>
        <SearchResults searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </SidebarLayout>
  );
}
