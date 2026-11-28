import { redirect } from "next/navigation";

import TaxonomyScreen, {
  TaxonomyAccessDenied,
} from "@/features/taxonomy/TaxonomyScreen";
import { getSessionWithRole, hasAnyRole } from "@/lib/auth/session.server";

export default async function AdminTaxonomyRoute() {
  const session = await getSessionWithRole();

  if (!session?.user?.id) {
    redirect("/auth/sign-in?callbackUrl=%2Fadmin%2Ftaxonomy");
  }

  if (!hasAnyRole(session.user.role, ["ADMIN", "EDITOR", "AUTHOR"])) {
    return <TaxonomyAccessDenied />;
  }

  return <TaxonomyScreen />;
}
