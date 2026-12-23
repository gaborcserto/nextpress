import { notFound } from "next/navigation";

import { UserEditScreen } from "@/features/users/UserEditScreen/UserEditScreen";
import { getSessionWithRole } from "@/lib/auth/session.server";

export default async function UserEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSessionWithRole();
  const { id } = await params;

  if (session?.user.role !== "ADMIN" || !id || id.length > 64) {
    notFound();
  }

  return <UserEditScreen id={id} />;
}
