export const privateDraftRuntimeRole = "np_private_app";

/**
 * Creates the restricted private-draft runtime role and its intended grants on a disposable
 * database. The guarded content rehearsal and the E2E private-draft run share this SQL so both
 * verify the same privilege set. Never run it against a shared or development database.
 */
export function privateDraftRuntimeRoleSql(database: string, password: string) {
  return `
          CREATE ROLE ${privateDraftRuntimeRole} LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
          GRANT CONNECT ON DATABASE ${database} TO ${privateDraftRuntimeRole};
          GRANT USAGE ON SCHEMA public TO ${privateDraftRuntimeRole};
          GRANT EXECUTE ON FUNCTION pg_control_system() TO ${privateDraftRuntimeRole};
          GRANT SELECT ON "User","Role","Account","Session","OAuthProvider","SiteSettings",
            "Page","PageRevision","PageOnTaxonomy","PageMedia","Taxonomy","Media",
            "MediaVariant","MediaVariantLease",
            "NavigationMenu","NavigationItem","NavigationAssignment",
            "NPContentFence","NPWorkingRevision",
            "NPWorkingMedia","NPWorkingTaxonomy","NPWorkingPage" TO ${privateDraftRuntimeRole};
          GRANT INSERT, DELETE ON "Session" TO ${privateDraftRuntimeRole};
          GRANT INSERT ON "NPContentFence","NPWorkingRevision","NPWorkingMedia","NPWorkingTaxonomy","NPWorkingPage" TO ${privateDraftRuntimeRole};
          GRANT UPDATE ON "NPContentFence" TO ${privateDraftRuntimeRole};
          GRANT UPDATE (id) ON "Media","Taxonomy" TO ${privateDraftRuntimeRole};
          -- Disposable cluster only, verified above and destroyed in finally.
          -- Narrow locked-read function avoids granting auth-table UPDATE.
          GRANT EXECUTE ON FUNCTION public.np_lock_publication_actor(text) TO ${privateDraftRuntimeRole};
          -- Allow only the publication mapper's columns, never identity/ownership,
          -- specialized historical data, counters, Page DELETE or history UPDATE.
          GRANT UPDATE ("title","slug","content","readingMinutes","excerpt","editorialLabel","homepageComposition","layout","listingTaxonomyId","pageDocument",
            "inHeaderMenu","inFooterMenu","status","publishedAt","workingVersion","updatedAt") ON "Page" TO ${privateDraftRuntimeRole};
          GRANT INSERT ON "PageRevision","PageOnTaxonomy" TO ${privateDraftRuntimeRole};
          GRANT DELETE ON "PageOnTaxonomy" TO ${privateDraftRuntimeRole};
          GRANT DELETE ON "Media","MediaVariant","MediaVariantLease" TO ${privateDraftRuntimeRole};

        `;
}
