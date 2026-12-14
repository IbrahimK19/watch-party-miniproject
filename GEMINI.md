# Watch party handoff

Continue the existing watch party in this open folder. Read START_HERE.md, AGENTS.md and docs/PROGRESS.md first, then docs/SYNOPSIS.md and docs/ENGINEERING_BRIEF.md. Use the current working files. Preserve local changes and stay on the engineering branch if Git is present. Do not reclone, reset, push or deploy. Check for running project tests and read their logs before starting duplicates. Launch the app locally, verify /api/status, and continue from the first unfinished verification gate. Record actual passes, failures and next actions in docs/PROGRESS.md after each milestone.

The app lives in `p2p-watch-party`. The local entry point is `start-watch-party.cmd` on Windows. Never commit local databases, test movies, profiles, .env files or dependency directories. Prior reports may predate the current implementation. Use the latest recorded evidence and preserve the original engineering brief.
