import { execFileSync } from "node:child_process";

import {
  dockerContext,
  databaseName,
  image,
  port,
  runLabel,
  runId,
  volumeName,
} from "./postgres-outage.config";

export function docker(...args: string[]) {
  return execFileSync("docker", ["--context", dockerContext, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30_000,
  }).trim();
}

export function inspectOwnedContainer(containerId: string | undefined) {
  if (!containerId) {
    throw new Error("The outage test has not created a database container");
  }

  const [container] = JSON.parse(docker("inspect", containerId)) as Array<{
    Id: string;
    Image: string;
    Config: { Labels: Record<string, string> };
    HostConfig: {
      Privileged: boolean;
      Binds: string[] | null;
      Mounts: Array<{ Type: string; Source: string; Target: string }>;
      PortBindings: Record<string, Array<{ HostIp: string; HostPort: string }>>;
    };
    Mounts: Array<{ Type: string; Name: string; Destination: string }>;
  }>;

  if (
    !container ||
    container.Id !== containerId ||
    container.Image !==
      docker("image", "inspect", image, "--format", "{{.Id}}") ||
    container.Config.Labels[runLabel.split("=")[0] ?? ""] !== runId ||
    container.Config.Labels["nextpress.outage.database"] !== databaseName ||
    container.HostConfig.Privileged ||
    (container.HostConfig.Binds?.length ?? 0) !== 0 ||
    container.HostConfig.Mounts.length !== 1 ||
    container.HostConfig.Mounts[0]?.Type !== "volume" ||
    container.HostConfig.Mounts[0]?.Source !== volumeName ||
    container.HostConfig.Mounts[0]?.Target !== "/var/lib/postgresql" ||
    container.Mounts.length !== 1 ||
    container.Mounts.some(
      (mount) =>
        mount.Type !== "volume" ||
        mount.Name !== volumeName ||
        mount.Destination !== "/var/lib/postgresql",
    ) ||
    container.HostConfig.PortBindings["5432/tcp"]?.[0]?.HostIp !==
      "127.0.0.1" ||
    container.HostConfig.PortBindings["5432/tcp"]?.[0]?.HostPort !==
      String(port)
  ) {
    throw new Error(
      "Refusing to control a database container without matching ownership evidence",
    );
  }

  return container;
}

export function inspectOwnedVolume(volumeCreated: boolean) {
  if (!volumeCreated) {
    throw new Error("The outage test has not created a database volume");
  }

  const [volume] = JSON.parse(docker("volume", "inspect", volumeName)) as {
    Name: string;
    Driver: string;
    Labels: Record<string, string>;
  }[];

  if (
    !volume ||
    volume.Name !== volumeName ||
    volume.Driver !== "local" ||
    volume.Labels[runLabel.split("=")[0] ?? ""] !== runId ||
    volume.Labels["nextpress.outage.database"] !== databaseName
  ) {
    throw new Error(
      "Refusing to control a database volume without matching ownership evidence",
    );
  }
}
