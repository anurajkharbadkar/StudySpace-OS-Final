## 2026-10-31T08:01:36Z
# Dispatch: Milestone 2 Remediation Developer
- Assigned role: Developer
- Milestone: Milestone 2: Core Workflows (Seats & Admissions) - Iteration 2 Remediation
- Working directory: /Users/anuraj/Documents/LAB2/.agents/teamwork/worker_m2_remediation/

## Mandatory Reading
1. /Users/anuraj/Documents/LAB2/.agents/teamwork/ORIGINAL_REQUEST.md
2. /Users/anuraj/Documents/LAB2/PROJECT.md
3. /Users/anuraj/Documents/LAB2/.agents/teamwork/challenger_m2_1/handoff.md
4. /Users/anuraj/Documents/LAB2/tests/admissions/challenger_stress.test.ts

## Specific Remediation Tasks
1. **Commercial Balance Due Bug (`src/context/StudySpaceContext.tsx:221`)**:
   Include security deposit in total payable calculation:
   ```typescript
   const totalCharge = data.fee + (data.deposit || 0);
   const balanceDue = Math.max(0, totalCharge - data.paidAmount);
   ```
   Ensure `student.status` is set to `'EXPIRING'` if `balanceDue > 0`.
   Ensure `receipt.balanceRemaining` is set to `balanceDue`.

2. **Shift-Aware Seat Reassignment (`src/context/StudySpaceContext.tsx:483-495`)**:
   Update `reassignSeat` to evaluate target seat availability using `getSeatForShift`:
   ```typescript
   const shiftId = student.activeMembership?.shiftId;
   const targetSeatView = getSeatForShift(newSeat, shiftId);
   if (targetSeatView.status !== "AVAILABLE") {
     return { success: false, message: `Target seat ${newSeat.seatCode} is currently ${targetSeatView.status.toLowerCase()} and cannot be assigned.` };
   }
   ```

3. **Collision & Maintenance Guards in `admitNewStudent` (`src/context/StudySpaceContext.tsx:208`)**:
   Reject admissions on blocked seats or already occupied shift slots:
   ```typescript
   const seatView = getSeatForShift(targetSeat, shift.id);
   if (targetSeat.status === 'BLOCKED' || seatView.status === 'OCCUPIED') {
     return { success: false, message: `Seat ${targetSeat.seatCode} is not available for enrollment.` };
   }
   ```

4. **Unique Student ID Generation (`src/context/StudySpaceContext.tsx:213`)**:
   Add random/entropy suffix to avoid millisecond collisions:
   ```typescript
   const studentId = `stu-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
   ```

5. **Email Format Validation in Admissions Wizard (`src/app/admissions/new/page.tsx:88-105`)**:
   In `validateStep1()`, add email format validation if email is provided:
   ```typescript
   if (kycData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(kycData.email.trim())) {
     errors.email = "Please enter a valid email address.";
   }
   ```

6. **Update Stress Tests in `tests/admissions/challenger_stress.test.ts`**:
   Update tests 1.3, 1.4, 2.4, 3.2, and 3.4 to assert the corrected, safe behavior:
   - 1.3: Booking FULL_DAY on an occupied morning seat returns `{ success: false }`.
   - 1.4: Booking on BLOCKED seat returns `{ success: false }`.
   - 2.4: Reassignment to a desk vacant in student's shift returns `{ success: true }`.
   - 3.2: Invalid email sets `errors.email`.
   - 3.4: Unpaid deposit results in `balanceDue > 0` and status `'EXPIRING'`.

7. **Verification**:
   - `pnpm run lint` (0 errors, 0 warnings)
   - `pnpm exec tsc --noEmit` (0 errors)
   - `pnpm run build` (clean Next.js 16 build)
   - `pnpm test` (all test suites pass 100%)

8. **Deliverables**:
   - Write changes to `/Users/anuraj/Documents/LAB2/.agents/teamwork/worker_m2_remediation/changes.md`.
   - Write handoff report to `/Users/anuraj/Documents/LAB2/.agents/teamwork/worker_m2_remediation/handoff.md`.

## Mandatory Integrity Warning
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
