# Sokoban Two-Agent Project

A TypeScript Sokoban game built by two independent AI agents: a Builder implements the game and a Tester creates black-box tests from the same specification.

## How It Works

```mermaid
flowchart LR
    Spec[Shared specification] --> Builder
    Spec --> Tester
    Builder -->|Writes game/src| Game[Sokoban game]
    Tester -->|Writes game/tests| Tests[Unit + E2E tests]
    Game --> Runner[Test runner]
    Tests --> Runner
    Runner -->|Failure report| Builder
    Runner -->|Dispute review| Tester
```

1. **Preflight** validates the Gemini API key, game dependencies, and bundled level solutions.
2. **Round 0** runs the Builder and Tester in parallel.
   - The Builder reads the specification and implements `game/src/index.ts` and `game/src/main.ts`.
   - The Tester writes Vitest and Playwright tests that cover acceptance criteria AC-1 through AC-28.
3. **Coverage gate** asks the Tester to add tests for any missing AC IDs.
4. **Test rounds** run TypeScript type-checking, unit tests, and browser tests.
5. The Builder receives a concise failure report and up to `MAX_ROUNDS` attempts to fix it.
6. If the Builder believes a test exceeds the specification, it files a dispute. The Tester then fixes or upholds the test.
7. A run succeeds only when every test passes and every AC has at least one passing test.

## Agent Rules

- Both agents receive only `spec/sokoban.md` as the behavioral specification.
- The Builder can read the spec and contracts, but can write only under `game/src/`.
- The Tester can read the spec and contracts, but can write only under `game/tests/`.
- Contract files, the HTML shell, and the shared specification are read-only.
- File and command access is sandboxed. Agent processes cannot inherit API keys or secrets.
- The Tester is black-box-oriented: it does not inspect implementation diagnostics.

## Project Layout

```text
spec/sokoban.md                 Shared game specification
game/contract/                  Read-only types and bundled levels
game/src/                       Game logic and browser UI
game/tests/unit/                Vitest unit tests
game/tests/e2e/                 Playwright browser tests
orchestrator/src/               Agent loop, tools, sandbox, logging, and commands
runs/<timestamp>/               Logs, round reports, AC status, and disputes
```

## Setup

From `agent/`, install both workspaces:

```powershell
npm --prefix orchestrator install
npm --prefix game install
Copy-Item .env.example .env
```

Edit `.env`:

```env
GEMINI_API_KEY=your_api_key
BUILDER_MODEL=gemini-2.5-pro
TESTER_MODEL=gemini-2.5-pro
MAX_ROUNDS=6
```

On Windows, Playwright is configured to use Microsoft Edge via `PW_CHANNEL=msedge`. Edge must be available locally.

## Commands

```powershell
npm run agents          # Run the two-agent build-and-test loop
npm run contract-check  # Validate bundled level solutions
npm run dev             # Start the Sokoban UI at localhost:5173
```

You can also run checks directly:

```powershell
npm --prefix game run typecheck
npm --prefix game run test:unit
npm --prefix game run test:e2e
npm --prefix game run build
```

## Game Interface

Open `http://localhost:5173` or select a bundled level with `?level=N`, for example:

```text
http://localhost:5173/?level=2
```

- Arrow keys or `W/A/S/D`: move
- `R`: reset
- `U`: undo
- Invalid or omitted level numbers load level 1

## Run Artifacts

Each agent run creates `runs/<timestamp>/` with:

- `log.jsonl` — messages, tool calls, commands, and progress
- `round-N.json` — test results for each round
- `ac-status.json` — pass/fail counts per acceptance criterion
- `files-builder.log` and `files-tester.log` — complete file-write history
- `disputes.md` — unresolved specification disputes, if any
