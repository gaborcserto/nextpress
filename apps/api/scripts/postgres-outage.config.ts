import { randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { disposableDockerContext } from "../src/lib/testing/docker-database";

export const dockerContext = disposableDockerContext().name;
export const repositoryRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
export const runId = randomBytes(6).toString("hex");
export const containerName = `nextpress-outage-${runId}`;
export const volumeName = `nextpress-outage-data-${runId}`;
export const databaseName = `nextpress_outage_${runId}`;
export const databasePassword = randomBytes(24).toString("hex");
export const runLabel = `nextpress.outage.run=${runId}`;
export const image =
  "postgres@sha256:073e7c8b84e2197f94c8083634640ab37105effe1bc853ca4d5fbece3219b0e8";
export const port = 55436;
export const apiPort = 49452;
export const adminPort = 49451;
export const webPort = 49450;
export const apiOrigin = `http://localhost:${apiPort}`;
export const adminOrigin = `http://localhost:${adminPort}`;
export const webOrigin = `http://localhost:${webPort}`;
export const authenticationOrigin = "https://admin.nextpress.test";
export const databaseUrl = `postgresql://postgres:${databasePassword}@127.0.0.1:${port}/${databaseName}`;
