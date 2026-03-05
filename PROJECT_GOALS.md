# imap-ts Project Goals

## Product Goals
- Publish the package to npm under the name `imap-ts`.
- Keep a **TypeScript-first** codebase (`src/` is the source of truth).
- Keep runtime behavior compatible with the original IMAP client API.

## Security Goals
- Remove vulnerable external dependencies where possible.
- Keep dependency tree minimal and auditable.
- Run `npm audit` before publish.

## Code Quality Goals
- Keep implementation short, readable, and maintainable.
- Avoid duplicate logic between source and build output.
- Generate `lib/` only from `tsc` build output.
- Refactor the test suite to run in a correct, modern structure (node:test), with clear/clean TypeScript tests.

## TypeScript & Style Goals
- Prefer modern TypeScript/ES syntax: `import`/`export` instead of `require` when possible.
- Avoid `var`; use `const` by default and `let` only when reassignment is needed.
- Prefer arrow functions over `function` when it does not harm readability or behavior.
- Keep code as short as possible while staying clear, clean, and understandable.
- Preserve all current functionality and runtime compatibility during refactors.
- Dont use `any` or `unknown` types; prefer precise typings and type inference.
- Avoid unnecessary type assertions (`as`).

## Release Goals
- Build from `src/` into `lib/`.
- Ensure tests pass before publish.
- Publish only files needed for consumers (`lib`, `README.md`, `LICENSE`).
