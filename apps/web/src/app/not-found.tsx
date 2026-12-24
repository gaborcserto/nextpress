import { PublicNotFoundContent } from "@/components/public-status/PublicNotFoundContent";

/** The 404 is self-contained and does not depend on site settings or the public shell. */
export default function NotFound() {
  return <PublicNotFoundContent />;
}
