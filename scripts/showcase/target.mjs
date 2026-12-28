// Refuses to write or capture against anything but a local stack. The seed also requires an explicit opt-in flag,
// because it writes records; capture only changes the Appearance template temporarily, so it skips that flag.
export function assertLocalShowcaseTarget({
  environment,
  adminOrigin,
  requireSeedFlag,
}) {
  if (environment.NODE_ENV === "production") {
    throw new Error(
      "The showcase tools are disabled when NODE_ENV is production.",
    );
  }

  if (requireSeedFlag && environment.ALLOW_SHOWCASE_SEED !== "true") {
    throw new Error(
      "Set ALLOW_SHOWCASE_SEED=true to seed the showcase content.",
    );
  }

  const hostname = new URL(adminOrigin).hostname;

  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname)) {
    throw new Error(
      "The showcase tools only run against a local Admin origin.",
    );
  }
}

// Reads "--name=value" or "--name value" from the command line. Environment variables are not used for these options,
// because the root Turborepo configuration would need each one declared.
export function optionValue(argv, name, fallback) {
  const inline = argv.find((argument) => argument.startsWith(`${name}=`));

  if (inline) {
    return inline.slice(name.length + 1);
  }

  const index = argv.indexOf(name);

  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
}
