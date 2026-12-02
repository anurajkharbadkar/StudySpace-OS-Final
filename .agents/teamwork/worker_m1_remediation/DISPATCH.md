## 2026-10-31T06:01:53Z
You are the Developer (role: teamwork_worker) on the StudySpace project team executing the Milestone 1 Remediation Package.

Working Directory: /Users/anuraj/Documents/LAB2/.agents/teamwork/worker_m1_remediation/
Original Request File: /Users/anuraj/Documents/LAB2/.agents/teamwork/ORIGINAL_REQUEST.md
Project Blueprint: /Users/anuraj/Documents/LAB2/PROJECT.md

MANDATORY FORENSIC AUDIT EVIDENCE TO READ:
/Users/anuraj/Documents/LAB2/.agents/teamwork/auditor_m1/handoff.md

Remediation Explorer Blueprints to Read:
- /Users/anuraj/Documents/LAB2/.agents/teamwork/explorer_m1_fix_persistence/handoff.md
- /Users/anuraj/Documents/LAB2/.agents/teamwork/explorer_m1_fix_build/handoff.md
- /Users/anuraj/Documents/LAB2/.agents/teamwork/explorer_m1_fix_integration/handoff.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Tasks to Execute:
1. In `src/lib/db.ts`:
   - Replace static `const TMP_FILE = path.join(DB_DIR, "studyspace-db.json.tmp")` with dynamic UUID temp file naming co-located in `DB_DIR`:
     `const tmpFile = path.join(DB_DIR, `studyspace-db.json.${crypto.randomUUID()}.tmp`);`
   - Wrap in `try ... finally` block ensuring `tmpFile` is unlinked via `await fs.unlink(tmpFile).catch(() => {})` if write/rename fails.
2. In `next.config.ts`:
   - Add `experimental: { agentUpgrade: false }` to disable the Next.js 16.4.0 agent upgrade interceptor prompt and enable clean unattended production builds.
3. In `tests/persistence/stress.test.ts`:
   - Line 131: Change `let readErrors` to `const readErrors`.
   - Lines 159-168: Add `seatCode: `S-${String(s + 1).padStart(3, "0")}`,`, change `type: 'STANDARD' as const` to `type: 'DEDICATED'`, change `(s % 2 === 0 ? 'AVAILABLE' : 'OCCUPIED') as const` to `(s % 2 === 0 ? 'AVAILABLE' : 'OCCUPIED') as SeatStatus`, and remove non-schema fields (`zone`, `shiftAllocations`).
4. In `vitest.config.mts`:
   - Add `fileParallelism: false` under `test: { ... }` so disk-mutating test suites run sequentially and do not collide.
5. In `src/context/StudySpaceContext.tsx`:
   - In `reassignSeat`, add guard `if (oldSeatId === newSeatId) return;` so self-reassignment does not clear the seat.
6. Verification:
   - Run `pnpm run lint` — must exit with code 0 (0 errors, 0 warnings).
   - Run `pnpm exec tsc --noEmit` — must exit with code 0.
   - Run `pnpm run build` — must compile production app cleanly with exit code 0.
   - Run `pnpm test` — must pass 100% of test suites (74/74 tests) with exit code 0.
7. Deliverables:
   - Document all changes in `/Users/anuraj/Documents/LAB2/.agents/teamwork/worker_m1_remediation/changes.md`.
   - Write self-contained `/Users/anuraj/Documents/LAB2/.agents/teamwork/worker_m1_remediation/handoff.md` with verbatim verification command outputs.
   - Maintain progress in `/Users/anuraj/Documents/LAB2/.agents/teamwork/worker_m1_remediation/progress.md`.
   - Send completion message to caller via send_message.
