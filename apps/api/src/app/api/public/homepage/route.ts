import { PublicHomepageSchema } from "@nextpress/shared/api-contracts";
import { z } from "zod";

import { bad, internalError, ok } from "@/lib/api/http";
import { withRequestLogging } from "@/lib/api/request-logging.server";
import {
  getPublishedHomepage,
  type HomepageTemplate,
} from "@/lib/public/homepage.server";
import { getPublicSiteSettings } from "@/lib/public/settings.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TemplateQuerySchema = z.object({
  template: z.enum(["minimal", "magazine"]).optional(),
});

/**
 * The homepage for one template. Without a template the configured one is used, so a client that
 * does not know the template still receives the sections that template renders.
 */
async function get(req: Request) {
  const params = new URL(req.url).searchParams;

  if (
    [...params.keys()].some(
      (key) => key !== "template" || params.getAll(key).length > 1,
    )
  ) {
    return bad("Invalid homepage query");
  }

  const parsed = TemplateQuerySchema.safeParse(Object.fromEntries(params));

  if (!parsed.success) {
    return bad("Invalid homepage query");
  }

  try {
    const configured = (await getPublicSiteSettings()).appearance
      ?.websiteTemplate;
    const template: HomepageTemplate =
      parsed.data.template ??
      (configured === "magazine" ? "magazine" : "minimal");

    const response = ok(
      PublicHomepageSchema.parse(await getPublishedHomepage(template)),
    );
    response.headers.set("Cache-Control", "no-store");

    return response;
  } catch (error) {
    return internalError(error);
  }
}

export const GET = withRequestLogging("public.content", get);
