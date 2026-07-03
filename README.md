# Fitness Tracker

A desktop strength-training progression tracker that imports your workouts from
Garmin Connect and turns them into insight: per-exercise history, estimated-1RM
and volume charts, personal records, goals with projected trendlines, and
concrete "what to do next session" recommendations.

Built with TypeScript end to end — Electron shell, React UI, SQLite storage —
and architected so the core logic and UI can later be reused for a web or
mobile app.

## Features (v1 roadmap)

- **Garmin import**: drag-and-drop FIT files or a full Garmin data export, plus
  live sync via your own Garmin Connect account
- **Set-level strength data**: exercises, sets, reps, and weights — fully
  editable, with a cleanup UI for Garmin's exercise-name guesses and missing
  weights
- **Progression analytics**: estimated 1RM over time, weekly volume/tonnage,
  rep-max tables, PR detection (weight, reps-at-weight, session volume, e1RM)
- **Goals**: per-exercise targets (e.g. "225 lb bench e1RM by October") with a
  projected trendline showing whether you're on track
- **Recommendations**: deterministic, explainable progression engine (double
  progression, plateau detection, deload suggestions)

## Development

```bash
npm install
npm run dev        # launch the desktop app with hot reload
npm test           # run unit tests across all packages
npm run typecheck  # strict TypeScript across the monorepo
npm run lint
```

### Repository layout

```
packages/core    # domain models, analytics, progression engine (pure TS, platform-agnostic)
packages/db      # SQLite persistence (drizzle-orm) behind repository interfaces from core
packages/garmin  # FIT parsing + Garmin Connect client (Node-only, Electron-free)
packages/ui      # React app (no Electron imports; talks to a typed AppApi)
apps/desktop     # Electron main + preload wiring it all together
```

The layering rule is enforced by lint: `core`, `ui`, and `garmin` may not
import `electron`. Porting to the web means reimplementing the `AppApi`
contract over HTTP and reusing everything else.

## Privacy & security

- All of your data stays on your machine, in a SQLite file under your OS
  user-data directory. There is no server component.
- Garmin login happens in a real embedded Garmin web page; this app never sees
  or stores your password. OAuth tokens are encrypted with the OS keychain
  (DPAPI on Windows) and stored outside the repository.
- The Garmin mobile client IDs that appear in source code are public constants
  shipped in every official Garmin app — they are not secrets.

## Disclaimer

Garmin sync uses the same unofficial web API that the Garmin Connect website
uses. It is not sanctioned by Garmin, may violate Garmin's Terms of Service,
and can break without notice when Garmin changes their systems. File import
(FIT / data export) always works as a fallback. This is a personal-use
project; use at your own risk.
