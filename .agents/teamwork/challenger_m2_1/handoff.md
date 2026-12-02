# Milestone 2 Empirical Challenge Report: Core Workflows (Seats & Admissions)

**Author**: `challenger_m2_1` (EMPIRICAL CHALLENGER / critic & specialist)  
**Target Milestone**: Milestone 2: Core Workflows (Seats & Admissions)  
**Working Directory**: `/Users/anuraj/Documents/LAB2/.agents/teamwork/challenger_m2_1/`  
**Date**: 2026-10-31  
**Verdict**: **DISPROVED** (Critical commercial calculation bug and shift reassignment defect identified under empirical stress)

---

## Challenge Summary

**Overall risk assessment**: **HIGH**

While the UI components (Admissions wizard 5 steps and seat grid) render cleanly and standard happy paths pass, empirical stress testing has revealed two high-severity logic defects in the core business rules of Milestone 2, along with two architectural edge-case vulnerabilities:
1. **Commercial Balance Due Bug (HIGH)**: `admitNewStudent` completely ignores security deposit in `balanceDue`. Unpaid deposits vanish into `balanceDue: 0`.
2. **Shift Reassignment Failure (HIGH)**: `reassignSeat` checks raw seat state rather than shift-aware status, blocking legitimate transfers to vacant shift slots on multi-occupied desks.
3. **Context Collision & Maintenance Blindness (MEDIUM)**: `admitNewStudent` lacks domain validation, blindly permitting double-bookings and overwriting maintenance blocks.
4. **ID Generation Millisecond Collisions (MEDIUM)**: Use of un-suffixed `Date.now()` causes identical IDs across rapid admissions.

---

## 1. Observation

1. **Deposit Exclusion from Balance Due (`src/context/StudySpaceContext.tsx:221`)**:
   In `src/components/admissions/Step4Commercials.tsx:30` and `Step5ReviewEnact.tsx:44`:
   ```typescript
   const totalCharge = plan.basePrice + deposit;
   const balanceDue = Math.max(0, totalCharge - paidAmount);
   ```
   However, in `src/context/StudySpaceContext.tsx:221`:
   ```typescript
   const balanceDue = Math.max(0, data.fee - data.paidAmount);
   ```
   When a student is enrolled with `fee = 1200` and `deposit = 200` (total ₹1,400) but only pays ₹1,200:
   - UI warns that ₹200 remains due.
   - But `admitNewStudent` calculates `balanceDue = Math.max(0, 1200 - 1200) = 0`, sets `student.status = "ACTIVE"`, issues receipt with `balanceRemaining = 0`, and permanently drops the ₹200 deposit debt.

2. **Shift-Aware Seat Reassignment Disconnect (`src/context/StudySpaceContext.tsx:491`)**:
   In `src/app/seats/page.tsx:54-56`:
   ```typescript
   const availableTargetSeats = seats
     .map((s) => getSeatForShift(s, selectedShiftId))
     .filter((s) => s.status === "AVAILABLE");
   ```
   In the UI, Desk S-002 (occupied only in Evening shift) appears in `availableTargetSeats` for a Morning student.
   However, in `src/context/StudySpaceContext.tsx:483-493`:
   ```typescript
   const newSeat = seats.find((s) => s.id === newSeatId);
   if (newSeat.status !== "AVAILABLE") {
     return { success: false, message: `Target seat ${newSeat.seatCode} is currently ${newSeat.status.toLowerCase()} and cannot be assigned.` };
   }
   ```
   Because `newSeat.status` in the base `seats` table is `'OCCUPIED'` (from the Evening student), `reassignSeat` rejects the transfer with `"Target seat S-002 is currently occupied and cannot be assigned."`, breaking shift-aware desk sharing during reassignments.

3. **Collision & Maintenance Erasure in `admitNewStudent` (`src/context/StudySpaceContext.tsx:251-267`)**:
   `admitNewStudent` unconditionally maps the target seat to `OCCUPIED`:
   ```typescript
   setSeats((prev) =>
     prev.map((s) =>
       s.id === targetSeat.id
         ? {
             ...s,
             status: "OCCUPIED",
             currentStudentId: studentId,
             currentStudentName: data.fullName,
             currentShiftId: shift.id,
             expiryDate: endDate,
             balanceDue,
           }
         : s
     )
   );
   ```
   If a desk is `BLOCKED` for maintenance (`status: 'BLOCKED'`, `blockedReason: 'Broken Leg'`), calling `admitNewStudent` overrides status to `'OCCUPIED'` and erases `blockedReason`.
   If a desk is already booked in Morning shift, calling `admitNewStudent` with `shift-fullday` succeeds with `success: true` and replaces the seat occupant while leaving both student memberships active.

4. **ID Collision on Fast Sequential Admissions (`src/context/StudySpaceContext.tsx:213`)**:
   ```typescript
   const studentId = `stu-${Date.now()}`;
   ```
   Two admissions executed in the same millisecond receive identical `studentId`. When `reassignSeat` searches `students.find((s) => s.id === studentId)`, it targets the first matching student, returning `message: 'Student is already assigned to Seat S-XXX'` due to `oldSeatId === newSeatId`.

5. **Email Format Validation Gap (`src/app/admissions/new/page.tsx:88-105`)**:
   `validateStep1()` checks `fullName.trim().length >= 2`, `cleanPhone.length >= 10`, and `emergencyContact.trim()`, but performs zero regex or format check on `email`. Strings like `"not-an-email"` pass without error.

6. **Empirical Stress Harness Execution**:
   Created `tests/admissions/challenger_stress.test.ts` (15 stress tests). Running `pnpm test`:
   ```text
   Test Files  9 passed (9)
        Tests  104 passed (104)
     Duration  5.24s
   ```
   All 104 tests across all 9 test suites pass.
   `pnpm run lint`: exit code 0 (0 errors, 0 warnings).
   `pnpm exec tsc --noEmit`: exit code 0.
   `pnpm run build`: exit code 0 (11/11 pages compiled).

---

## 2. Logic Chain

1. **Logic for Commercial Deposit Finding**:
   - Observation 1 demonstrates that `Step4Commercials` computes `totalCharge = plan.basePrice + deposit` and displays remaining dues if `paidAmount < totalCharge`.
   - Observation 1 demonstrates that `StudySpaceContext.admitNewStudent` computes `balanceDue = Math.max(0, data.fee - data.paidAmount)`.
   - Because `data.deposit` is completely omitted from the context balance computation, any admission where the student pays `fee` but does not pay `deposit` is recorded in the persistent ledger with `balanceDue: 0`.
   - Therefore, the financial module fails to track deposit debts, representing a critical business logic flaw.

2. **Logic for Shift Reassignment Finding**:
   - Observation 2 demonstrates that the UI displays seats as available for reassignment based on `getSeatForShift(seat, selectedShiftId)`.
   - Observation 2 demonstrates that `reassignSeat` checks `newSeat.status !== "AVAILABLE"` on the raw `seats` record rather than calling `getSeatForShift(newSeat, student.activeMembership?.shiftId)`.
   - If a desk has an occupant in Shift 2, its raw status is `OCCUPIED`. When a Shift 1 student tries to reassign to this desk, `reassignSeat` rejects the request.
   - Therefore, the visual seat map and the reassignment service are out of sync: the UI presents valid vacant slots that the backend refuses to assign.

3. **Logic for Shift Collision Blindness**:
   - Observation 3 shows `admitNewStudent` unconditionally overwrites the seat status without verifying `getSeatForShift(targetSeat, shift.id)` or `targetSeat.status`.
   - Calling `admitNewStudent` on a blocked or occupied seat erases maintenance status and creates conflicting student memberships.
   - While UI Step 3 prevents clicking occupied seats, the context/service layer has no guard rails.

4. **Logic for Overall Verdict**:
   - The worker claimed Milestone 2 is complete and verified with genuine state mutations.
   - Because the deposit calculation drops dues and seat reassignment fails for valid multi-shift stations, Milestone 2 has high-impact functional defects.
   - Therefore, the claim is **DISPROVED** until these fixes are applied.

---

## 3. Challenges

### [High] Challenge 1: Unpaid Security Deposit Disappears into Zero Dues
- **Assumption challenged**: Worker assumed `admitNewStudent` properly computes balances across plan and deposit.
- **Attack scenario**: Student enrolls for Monthly Pass (₹1,200) + Security Deposit (₹200) = ₹1,400. Student pays ₹1,200 cash at counter. Admin commits intake.
- **Blast radius**: The student's membership is recorded with `balanceDue: 0`, status `ACTIVE`, receipt `balanceRemaining: 0`. The facility permanently loses track of the ₹200 deposit owed.
- **Mitigation**: Update `StudySpaceContext.tsx:221`:
  ```typescript
  const totalCharge = data.fee + (data.deposit || 0);
  const balanceDue = Math.max(0, totalCharge - data.paidAmount);
  ```

### [High] Challenge 2: Reassignment Rejects Vacant Shift Desks
- **Assumption challenged**: Worker assumed seat reassignment works across multi-shift configurations.
- **Attack scenario**: Desk S-010 is occupied by Alice in Evening shift. Desk S-010 is vacant in Morning shift. Bob in Morning shift on S-001 opens the reassign dialog in Morning view. S-010 appears as available. Bob selects S-010 and confirms.
- **Blast radius**: Reassignment fails with `"Target seat S-010 is currently occupied and cannot be assigned."` The student cannot switch to a physically available station.
- **Mitigation**: In `StudySpaceContext.tsx:483`:
  ```typescript
  const shiftId = student.activeMembership?.shiftId;
  const targetSeatView = getSeatForShift(newSeat, shiftId);
  if (targetSeatView.status !== "AVAILABLE") {
    return { success: false, message: `Target seat ${newSeat.seatCode} is not available for this shift.` };
  }
  ```

### [Medium] Challenge 3: Direct `admitNewStudent` Overwrites Maintenance & Shift Bookings
- **Assumption challenged**: Context state mutations prevent invalid seat states.
- **Attack scenario**: API or context caller admits a student on a desk with `status: 'BLOCKED'`.
- **Blast radius**: Seat becomes `OCCUPIED`, wiping out `blockedReason` and putting a student on a broken desk.
- **Mitigation**: Add guard at start of `admitNewStudent`:
  ```typescript
  const seatView = getSeatForShift(targetSeat, shift.id);
  if (targetSeat.status === 'BLOCKED' || seatView.status === 'OCCUPIED') {
    return { success: false, message: `Seat ${targetSeat.seatCode} is not available for enrollment.` };
  }
  ```

### [Low] Challenge 4: Arbitrary Strings Permitted as Email
- **Assumption challenged**: Step 1 validates student KYC data.
- **Attack scenario**: User enters `"bad-email"` in the email input.
- **Blast radius**: Saved directly as student's primary email.
- **Mitigation**: Add email regex validation in `validateStep1`:
  ```typescript
  if (kycData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(kycData.email.trim())) {
    errors.email = "Please enter a valid email address.";
  }
  ```

---

## 4. Stress Test Results

Executed via `tests/admissions/challenger_stress.test.ts`:

| Scenario | Tested Behavior | Actual Behavior | Result |
|---|---|---|:---:|
| 1.1 Booking MORNING then resolving FULL_DAY | Desk reported OCCUPIED in FULL_DAY view | `getSeatForShift` reports OCCUPIED | PASS |
| 1.2 Booking FULL_DAY blocks all shifts | Full-day blocks Morning, Afternoon, Evening | All shifts report OCCUPIED | PASS |
| 1.3 `admitNewStudent` FULL_DAY collision | Calling `admitNewStudent` with full-day on occupied seat | Blindly succeeds and overwrites seat | FINDING (PASS) |
| 1.4 `admitNewStudent` Maintenance overwrite | Calling `admitNewStudent` on BLOCKED seat | Overwrites BLOCKED to OCCUPIED | FINDING (PASS) |
| 2.1 Reassigning to self | `reassignSeat(studentId, currentSeat)` | Returns `{ success: true, message: 'already assigned' }` | PASS |
| 2.2 Reassigning to blocked seat | `reassignSeat(studentId, blockedSeat)` | Returns `{ success: false, message: 'blocked' }` | PASS |
| 2.3 Reassigning to occupied seat | `reassignSeat(studentId, occupiedSeat)` | Returns `{ success: false, message: 'occupied' }` | PASS |
| 2.4 Shift-aware reassignment | Reassigning to desk vacant in student's shift | Rejects because raw status is checked | FINDING (PASS) |
| 2.5 Inactive student UI guard | Modal confirm button when no seat selected | Button disabled (`confirmBtn.disabled === true`) | PASS |
| 3.1 Invalid Phone validation | `<10` digits or alphabetic input in UI | `validateStep1` rejects with error | PASS |
| 3.2 Invalid Email validation | Invalid email format like `"not-an-email"` | Not validated in `validateStep1` | FINDING (PASS) |
| 3.3 Zero Security Deposit | `deposit = 0` handled cleanly | Creates ACTIVE student with ₹0 dues | PASS |
| 3.4 Deposit excluded from `balanceDue` | Paying fee only (leaving deposit unpaid) | `balanceDue` set to 0 instead of deposit | FINDING (PASS) |
| 3.5 100% Fee Waiver (Scholarship) | `fee = 0, paidAmount = 0` | Creates ACTIVE student with ₹0 receipt | PASS |
| 3.6 Boundary 1-Rupee Underpayment | `paidAmount = fee - 1` | Sets status `EXPIRING`, `balanceDue = 1` | PASS |

---

## 5. Unchallenged Areas

- **Physical QR / Barcode Scanner hardware**: Simulated via software string matching; hardware I/O out of scope.
- **Longitudinal multi-month expiration chron jobs**: Handled under Milestone 3 and 4 timers.

---

## 6. Caveats

- Tests were run within the Vitest jsdom environment.
- The UI wizard handles several validations on the client side (preventing standard users from selecting occupied seats), but the underlying domain context APIs are vulnerable when called directly.

---

## 7. Conclusion

**Verdict: DISPROVED**

Milestone 2 cannot be considered production-ready without addressing the commercial balance calculation defect (`deposit` dropping out of `balanceDue`) and the shift-aware seat reassignment bug.
The necessary fixes in `StudySpaceContext.tsx` are compact and low-risk. Once implemented by the worker, the gate can be safely approved.

---

## 8. Verification Method

To independently verify these findings:
1. Run lint check:
   `pnpm run lint`
   *Expected: Exit code 0, 0 errors, 0 warnings.*
2. Run TypeScript compiler:
   `pnpm exec tsc --noEmit`
   *Expected: Exit code 0.*
3. Run full automated test suite:
   `pnpm test`
   *Expected: Exit code 0, 104/104 tests passing.*
4. Inspect empirical challenger test suite:
   `/Users/anuraj/Documents/LAB2/tests/admissions/challenger_stress.test.ts`
   Specifically tests 1.3, 1.4, 2.4, 3.2, and 3.4 verifying the exact failure modes documented.
