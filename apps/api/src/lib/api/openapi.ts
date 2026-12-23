import { deliveryPaths } from "./openapi-delivery";
import { addAdminPaths } from "./openapi-paths-admin";
import { basePaths } from "./openapi-paths-base";
import { schemas } from "./openapi-schemas";
import { version } from "../../../package.json";

import type { OpenAPIV3 } from "openapi-types";

const paths: OpenAPIV3.PathsObject = { ...basePaths };

Object.assign(paths, deliveryPaths);
addAdminPaths(paths);

export const openApiDocument: OpenAPIV3.Document = {
  openapi: "3.0.3",
  info: {
    title: "NextPress API",
    version,
    description:
      "First-party admin-host HTTP API. Contract version follows the admin package. Better Auth owns /api/auth/* (session, credential and OAuth flows), excluded from this contract. Docs visibility does not enforce endpoint security. JSON Schema cannot express all custom refinements; runtime validation remains authoritative.",
  },
  tags: ["Health", "Content", "Tags", "Users", "Settings"].map((name) => ({
    name,
  })),
  paths,
  components: {
    schemas,
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "better-auth.session_token",
        description:
          "Better Auth signed HttpOnly session cookie on local HTTP. Sign in using the admin application.",
      },
      secureSessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "__Secure-better-auth.session_token",
        description:
          "Better Auth signed HttpOnly session cookie on HTTPS. Role checks are server-side.",
      },
    },
  },
};
