# Agent engineering

NextPress keeps its agent guidance in a small set of connected layers. The repository [AGENTS.md](../AGENTS.md) sets the shared rules and repository facts. The [.agents/README.md](../.agents/README.md) lists the available resources. Its skills give focused technical guidance, and its workflows describe repeatable processes. The `scripts/` directory contains the tools that validate and support these resources.

Several checks run automatically. The pre-commit hook checks readability and runs relevant linting, formatting and unit tests on staged changes. `npm run agents:validate` checks the structure and links in agent resources; `npm run agents:test` tests that validator. CI runs these checks alongside code quality gates, CodeQL security analysis and a dependency audit.

For repository checks, `check:changed` targets changed files, `check:all` runs the standard checks, and `check:full` runs the broader verification set. See [Development](development.md#checks) for the exact commands and scope.

People remain responsible for deciding what to stage, whether to commit or push, approving dependency changes, and reviewing the final agent-generated diff. A typical change starts with a task and repository inspection, follows the relevant skill or workflow, updates the owning files, and runs focused checks before a human reviews the result.
