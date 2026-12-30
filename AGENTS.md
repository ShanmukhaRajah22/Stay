# Repository Guidelines

## Project Structure

Stay is a React and Express hotel booking app. UI routes and pages live in `client/app/` and `client/features/`; shared UI lives in `client/components/ui/`. The API is mounted in `server/app.ts`. Follow feature routes, controllers, services, and repositories in `server/features/`. PostgreSQL schemas and inventory locks live in `server/db/`, migrations in `server/migrations/`, and shared Zod contracts in `shared/`. Demo images live in `client/public/images/stay/`. See the [README](README.md) and [API reference](docs/api.md).

## Development and Testing

- `npm ci`, `npm run db:migrate`, and `npm run dev` install dependencies, migrate the development database, and start the app.
- `npm test` runs `server/*.test.ts` against a separate `TEST_DATABASE_URL`. Use Playwright specs in `tests/browser/` for complete browser flows. Run them with `npm run test:browser`.
- `npm run typecheck` checks TypeScript and `npm run build` also builds the client. `npm run eval:ai-search` calls Groq and uses provider quota.
- Keep bookings, cancellations, room capacity changes, and archive operations on the shared Room Type locking path. Use the real PostgreSQL tests for changes to inventory behavior.

## Coding and Documentation

Use two-space indentation, descriptive names, kebab-case filenames, and the existing `.routes.ts`, `.controller.ts`, `.service.ts`, and `.repository.ts` naming patterns. Validate external inputs with Zod. Keep provider access and secrets server-side. Update the endpoint examples and screenshots when their behavior changes. Run `git diff --check` and check Markdown links.

## Git and GitHub Workflow

Check the branch and status, synchronize safely, and preserve unrelated changes. Verify acceptance criteria, run applicable checks, review the diff for secrets and unintended files, and stage only relevant changes. Commit with an imperative Conventional Commit subject such as `docs: document the booking API`. Push to the approved branch, verify the remote, and report the branch, commit, and checks. The agent handles Git operations. Stop on merge conflicts. Avoid force pushes, history rewrites, failing checks, commits in Plan mode, and publishing `.env` files. Deployment and PR merges require separate authorization. Pull requests should include the purpose, checks, linked issue, and screenshots when helpful.

## Agent Skills

Stay tracks work in GitHub Issues at `ShanmukhaRajah22/Stay`. When present, the checkout’s `docs/agents/` guides define the tracker workflow, default triage labels, and single-context domain documentation.
