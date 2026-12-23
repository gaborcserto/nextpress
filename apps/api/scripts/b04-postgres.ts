import { randomBytes } from "node:crypto";
import { unlinkSync, writeFileSync } from "node:fs";
import { z } from "zod";

import { docker, npm, sql } from "./b04-postgres.processes";
import { runFamilySuites } from "./b04-postgres.suites";
import { disposableDatabaseName } from "../src/lib/testing/disposable-database";
import {
  disposableManifestPath,
  removeDisposableNetwork,
  verifyDockerEvidence,
  verifyDisposableDatabase,
  verifyDockerTarget,
  verifyLocalDocker,
  verifyProvisioningCleanup,
  watchDisposableInterrupt,
  type DisposableManifest,
} from "../src/lib/testing/docker-database";
import { redactVerificationOutput } from "../src/lib/testing/verification-process";

type Family = "content" | "security";
type Interruption = ReturnType<typeof watchDisposableInterrupt>;

// Mutable lifecycle state: cleanup must act on whatever was created before a failure.
type Cluster = {
  run: string;
  database: string;
  port: number;
  image: string;
  password: string;
  nonce: string;
  network?: string;
  container?: string;
  manifest?: DisposableManifest;
  clusterVerified: boolean;
  evidenceCreated: boolean;
};

type ConfiguredRuntime = Awaited<ReturnType<typeof configureRuntime>>;

type ProvisionedCluster = Cluster & {
  container: string;
  network: string;
  manifest: DisposableManifest;
};

async function verifyFamily(family: Family) {
  const cluster = newCluster(family);
  const interruption = watchDisposableInterrupt();

  try {
    await createCluster(cluster, interruption);

    if (!isProvisioned(cluster)) {
      throw new Error("Disposable cluster was not provisioned");
    }

    await awaitClusterIdentity(cluster);
    provisionRoles(cluster);
    await runVerifiedSuites(family, cluster, interruption);
  } catch (error) {
    console.error(
      "PostgreSQL provisioning/database/test failure:",
      redactVerificationOutput(
        error instanceof Error ? error.message : String(error),
      ),
    );
    throw error;
  } finally {
    await removeDisposableResources(cluster, interruption);
  }
}

// Verifies the image digest before any disposable resource is created.
function newCluster(family: Family): Cluster {
  verifyLocalDocker();
  const run = randomBytes(6).toString("hex");
  const reference =
    "postgres@sha256:073e7c8b84e2197f94c8083634640ab37105effe1bc853ca4d5fbece3219b0e8";
  docker("pull", reference);

  return {
    run,
    database: `nextpress_${family === "content" ? "phase1" : "security"}_verify_${run}`,
    port: family === "content" ? 55432 : 55433,
    image: docker("image", "inspect", reference, "--format", "{{.Id}}"),
    password: randomBytes(32).toString("hex"),
    nonce: randomBytes(32).toString("hex"),
    clusterVerified: false,
    evidenceCreated: false,
  };
}

async function runVerifiedSuites(
  family: Family,
  cluster: ProvisionedCluster,
  interruption: Interruption,
) {
  const runtime = await configureRuntime(family, cluster);

  try {
    await prepareDatabase(family, cluster, runtime, interruption);
    await runFamilySuites({
      family,
      prisma: runtime.prisma,
      container: cluster.container,
      database: cluster.database,
      password: cluster.password,
      port: cluster.port,
      interruption,
    });
    await interruption.checkpoint();
    await verifyDisposableDatabase(
      cluster.database,
      runtime.prisma,
      cluster.manifest,
    );
    console.log(
      "Cleanup inventory",
      await runtime.prisma.user.count(),
      await runtime.prisma.page.count(),
      await runtime.prisma.taxonomy.count(),
    );
  } finally {
    await runtime.prisma.$disconnect();
  }
}

// Creates the network and the container, then the manifest, which must match the
// independently inspected Docker topology before PostgreSQL starts.
async function createCluster(cluster: Cluster, interruption: Interruption) {
  const { run, port, password, database, image } = cluster;
  const networkName = `nextpress-b04-${run}`;
  const network = docker(
    "network",
    "create",
    "--driver",
    "bridge",
    "--label",
    `nextpress.disposable=${run}`,
    networkName,
  );
  cluster.network = network;
  const container = createDisposableContainer({
    run,
    networkName,
    port,
    password,
    database,
    image,
  });
  cluster.container = container;
  await interruption.checkpoint();
  docker("start", container);
  const address = containerAddress(container);
  const manifest: DisposableManifest = {
    run,
    container,
    image,
    network,
    address,
    port,
    database,
    cluster: "0",
    nonce: cluster.nonce,
  };
  cluster.manifest = manifest;
  verifyDockerEvidence(
    manifest,
    JSON.parse(docker("inspect", container)),
    JSON.parse(docker("network", "inspect", network)),
  );
}

type ContainerSpec = {
  run: string;
  networkName: string;
  port: number;
  password: string;
  database: string;
  image: string;
};

function createDisposableContainer(spec: ContainerSpec) {
  const { run, networkName, port, password, database, image } = spec;

  return docker(
    "create",
    "--name",
    `nextpress-b04-disposable-${run}`,
    "--label",
    `nextpress.disposable=${run}`,
    "--network",
    networkName,
    "--publish",
    `127.0.0.1:${port}:5432`,
    "--tmpfs",
    "/var/lib/postgresql:rw",
    "--env",
    `POSTGRES_PASSWORD=${password}`,
    "--env",
    "POSTGRES_USER=b04_provisioner",
    "--env",
    `POSTGRES_DB=${database}`,
    image,
  );
}

function containerAddress(container: string) {
  const endpoints = z
    .record(z.string(), z.object({ IPAddress: z.string() }))
    .parse(
      JSON.parse(
        docker(
          "inspect",
          container,
          "--format",
          "{{json .NetworkSettings.Networks}}",
        ),
      ),
    );
  const address = Object.values(endpoints)[0]?.IPAddress;

  if (!address) {
    throw new Error("Missing disposable endpoint");
  }

  return address;
}

// Waits for PostgreSQL, then binds the cluster identity to the manifest.
async function awaitClusterIdentity(cluster: ProvisionedCluster) {
  const { container, database, manifest } = cluster;
  let ready = false;

  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      if (sql(container, database, "SELECT 1") === "1") {
        ready = true;
        break;
      }
    } catch {
      // Initialization has a bounded readiness deadline; no database mutation is retried.
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  if (!ready) {
    throw new Error("Disposable cluster did not start");
  }

  manifest.cluster = sql(
    container,
    database,
    "SELECT system_identifier FROM pg_control_system()",
  );
  verifyDockerTarget(manifest);
  cluster.clusterVerified = true;
}

// First mutations occur only on the newly created, independently inspected cluster.
function provisionRoles(cluster: ProvisionedCluster) {
  const { container, database, password, nonce } = cluster;

  sql(
    container,
    database,
    `
    CREATE ROLE b04_runtime LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
    CREATE ROLE nextpress_dev_api LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
    REVOKE ALL ON DATABASE postgres, template0, template1 FROM PUBLIC;
    REVOKE ALL ON DATABASE ${database} FROM PUBLIC;
    GRANT CONNECT ON DATABASE ${database} TO b04_runtime;
    GRANT CONNECT ON DATABASE ${database} TO nextpress_dev_api;
    ALTER SCHEMA public OWNER TO b04_runtime;
    GRANT USAGE ON SCHEMA public TO nextpress_dev_api;
    CREATE SCHEMA b04_identity AUTHORIZATION b04_provisioner;
    CREATE TABLE b04_identity.marker(nonce text NOT NULL);
    INSERT INTO b04_identity.marker VALUES ('${nonce}');
    GRANT USAGE ON SCHEMA b04_identity TO b04_runtime;
    GRANT SELECT ON b04_identity.marker TO b04_runtime;
    GRANT EXECUTE ON FUNCTION pg_control_system() TO b04_runtime;
  `,
  );
}

// Points this process at the verified cluster; families run in separate processes.
async function configureRuntime(family: Family, cluster: ProvisionedCluster) {
  const url = `postgresql://b04_runtime:${cluster.password}@127.0.0.1:${cluster.port}/${cluster.database}`;
  process.env.DATABASE_URL = url;
  delete process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL;
  delete process.env.NEXTPRESS_SECURITY_TEST_DATABASE_URL;
  const optIn =
    family === "content"
      ? "NEXTPRESS_CONTENT_TEST_DATABASE_URL"
      : "NEXTPRESS_SECURITY_TEST_DATABASE_URL";
  process.env[optIn] = url;
  // Derive maintenance identity from this independently verified disposable run.
  process.env.NEXTPRESS_BACKFILL_DATABASE_NAME = cluster.manifest.database;
  process.env.NEXTPRESS_BACKFILL_CLUSTER_ID = cluster.manifest.cluster;
  process.env.NEXTPRESS_BACKFILL_DATABASE_ROLE = "b04_runtime";
  const { prisma } = await import("@nextpress/db/src/client");

  return { prisma, url };
}

async function prepareDatabase(
  family: Family,
  cluster: ProvisionedCluster,
  runtime: ConfiguredRuntime,
  interruption: Interruption,
) {
  const { container, database, manifest } = cluster;
  const { prisma, url } = runtime;

  await verifyDisposableDatabase(
    disposableDatabaseName(url, url, family),
    prisma,
    manifest,
  );
  // Exclusive creation prevents overwriting evidence owned by another run.
  writeFileSync(disposableManifestPath, JSON.stringify(manifest), {
    flag: "wx",
    mode: 0o600,
  });
  cluster.evidenceCreated = true;
  await interruption.checkpoint();
  npm(["--workspace", "@nextpress/db", "run", "prisma:deploy"]);
  await interruption.checkpoint();
  await verifyDisposableDatabase(database, prisma, manifest);
  sql(
    container,
    database,
    `GRANT SELECT ON "Media","Page","PageMedia","PageRevision" TO nextpress_dev_api;`,
  );
  sql(
    container,
    database,
    `INSERT INTO "Role" (id,name) VALUES ('b04-admin','ADMIN'),('b04-editor','EDITOR'),('b04-author','AUTHOR'),('b04-subscriber','SUBSCRIBER') ON CONFLICT DO NOTHING;`,
  );

  if (family === "content") {
    sql(
      container,
      database,
      `
          CREATE ROLE np_media_app LOGIN PASSWORD '${cluster.password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
          GRANT CONNECT ON DATABASE ${database} TO np_media_app;
          GRANT USAGE ON SCHEMA public TO np_media_app;
          GRANT EXECUTE ON FUNCTION pg_control_system() TO np_media_app;
          GRANT SELECT ON "Media","MediaVariant","MediaVariantLease","MediaVariantAttemptFile" TO np_media_app;
          GRANT UPDATE (id) ON "Media" TO np_media_app;
          GRANT INSERT, UPDATE, DELETE ON "MediaVariant","MediaVariantLease" TO np_media_app;
          GRANT INSERT ON "MediaVariantAttemptFile" TO np_media_app;
        `,
    );
  }
}

// Destruction requires the same evidence as provisioning. An identity
// mismatch deliberately leaves resources for investigation.
async function removeDisposableResources(
  cluster: Cluster,
  interruption: Interruption,
) {
  const { run, container, network, manifest } = cluster;

  try {
    verifyLocalDocker();

    if (container && network) {
      if (cluster.clusterVerified && manifest) {
        verifyDockerTarget(manifest);
      } else {
        verifyProvisioningCleanup(
          { run, container, network, image: cluster.image, port: cluster.port },
          JSON.parse(docker("inspect", container)),
          JSON.parse(docker("network", "inspect", network)),
        );
      }

      docker("rm", "--force", container);
    }

    if (network) {
      removeDisposableNetwork(network, run);
    }

    if (cluster.evidenceCreated) {
      unlinkSync(disposableManifestPath);
    }

    console.log("Disposable cluster, network and evidence removed");
  } catch (error) {
    console.error(
      `Cleanup failure for run ${run} (container ${container ?? "none"}, network ${network ?? "none"}):`,
      redactVerificationOutput(
        error instanceof Error ? error.message : String(error),
      ),
    );
    process.exitCode = 1;
  } finally {
    interruption.close();
  }
}

// Type predicate: narrows the same object, so later phases update the state cleanup reads.
function isProvisioned(cluster: Cluster): cluster is ProvisionedCluster {
  return Boolean(cluster.container && cluster.network && cluster.manifest);
}

const family = process.argv[2];
const mediaReconciliationOnly = process.argv.includes(
  "--media-reconciliation-only",
);
const mediaVariantBackfillOnly = process.argv.includes(
  "--media-variant-backfill-only",
);
const privateDraftPreviewOnly = process.argv.includes(
  "--private-draft-preview-only",
);
const privateDraftHttpOnly = process.argv.includes("--private-draft-http-only");
const privateDraftHttpAfterPersistence = process.argv.includes(
  "--private-draft-http-after-persistence",
);
const mediaDetailsOnly = process.argv.includes("--media-details-only");

if (family !== "content" && family !== "security") {
  throw new Error("Specify content or security");
}

if (
  (mediaReconciliationOnly ||
    mediaVariantBackfillOnly ||
    privateDraftPreviewOnly ||
    privateDraftHttpOnly ||
    privateDraftHttpAfterPersistence ||
    mediaDetailsOnly ||
    process.argv.includes("--working-aggregate-only") ||
    process.argv.includes("--legacy-backfill-fence-only")) &&
  family !== "content"
) {
  throw new Error(
    "Focused integration verification requires the content family",
  );
}

verifyFamily(family).catch((error: unknown) => {
  console.error(
    redactVerificationOutput(
      error instanceof Error ? error.message : String(error),
    ),
  );
  console.error(
    "Disposable PostgreSQL verification failed; sanitized diagnostics above",
  );
  process.exitCode = 1;
});
