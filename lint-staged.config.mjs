import path from "node:path";

// ESLint resolves its flat configuration from the working directory, so each
// workspace's files are linted through that workspace's own `npm exec`.
const workspaces = [
  "apps/admin",
  "apps/api",
  "apps/web",
  "packages/db",
  "packages/eslint-config",
  "packages/media-ui",
  "packages/shared",
];

const lintableSource = /\.[cm]?[jt]sx?$/;

function relativeToRoot(file) {
  return path
    .relative(process.cwd(), path.resolve(file))
    .split(path.sep)
    .join("/");
}

function quoted(files) {
  return files.map((file) => JSON.stringify(file)).join(" ");
}

function lintCommands(files) {
  const sources = files
    .map(relativeToRoot)
    .filter((file) => lintableSource.test(file));
  const byWorkspace = new Map();
  const rootFiles = [];

  for (const file of sources) {
    const workspace = workspaces.find((name) => file.startsWith(`${name}/`));

    if (!workspace) {
      rootFiles.push(file);
      continue;
    }

    const group = byWorkspace.get(workspace) ?? [];
    group.push(file.slice(workspace.length + 1));
    byWorkspace.set(workspace, group);
  }

  const commands = [...byWorkspace].map(
    ([workspace, group]) =>
      `npm --workspace ${workspace} exec -- eslint --max-warnings 0 --no-warn-ignored ${quoted(group)}`,
  );

  if (rootFiles.length) {
    commands.push(
      `eslint --max-warnings 0 --no-warn-ignored ${quoted(rootFiles)}`,
    );
  }

  return commands;
}

// Readability spacing is checked on staged source files, matching the repository-wide lint.
function readabilityCommands(files) {
  const sources = files
    .map(relativeToRoot)
    .filter((file) => lintableSource.test(file));

  return sources.length
    ? [`node scripts/readability.mjs --files ${quoted(sources)}`]
    : [];
}

export default {
  "*.{js,jsx,mjs,cjs,ts,tsx,mts,cts,css,scss,json,jsonc,yml,yaml,md,mdx,html}":
    (files) => [
      `oxfmt --write ${quoted(files.map(relativeToRoot))}`,
      ...readabilityCommands(files),
      ...lintCommands(files),
    ],
};
