Operate as a team with one head of the entire team, the business analyst, the dev, the tester, etc. Execute the entire development of the StudySpace web application to deliver a production-ready system.

Working directory: /Users/anuraj/Documents/LAB2
Integrity mode: development

## Requirements

### R1. End-to-end StudySpace Application Development
Develop the StudySpace web application into a complete, functioning production-ready system covering core study space management capabilities including seat management, admissions, attendance tracking, payments, and student records. Maintain data locally using in-memory or file-based persistence within the repository.

### R2. Team Structure and Role Execution
Organize and execute the work using the specified team roles: one head of the entire team overseeing the overall project, a business analyst specifying requirements and user flows, a developer implementing the application code, and a tester verifying functionality.

### R3. Automated Testing and Quality Verification
Implement and execute automated test suites within the repository to verify that core workflows and business logic function reliably without regressions.

## Acceptance Criteria

### Build and Code Quality
- [ ] Application compiles and builds cleanly without errors (`pnpm run build` succeeds).
- [ ] Project lint checks pass without errors (`pnpm run lint` succeeds).

### Functional Workflows
- [ ] Seat management, admissions, attendance tracking, payments, and student records workflows are functional.
- [ ] Application state persists locally across user sessions using local repository persistence.

### Verification and Deliverables
- [ ] Automated test suite covering the key functional workflows passes successfully.
- [ ] Requirements specification, architecture summary, and test verification reports are documented in the repository.
