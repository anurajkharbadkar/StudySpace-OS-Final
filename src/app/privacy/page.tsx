import Link from "next/link";
import type { Metadata } from "next";
import { buttonClasses } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Privacy Policy — StudySpace OS",
  description:
    "Privacy Policy for StudySpace OS web and Android applications.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-page text-fg px-4 py-10 sm:py-14">
      <div className="mx-auto max-w-3xl rounded-container border border-line bg-surface p-6 sm:p-10 elevation-1">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-6">
          <div>
            <p className="text-overline font-semibold uppercase tracking-wider text-accent">
              StudySpace OS
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
              Privacy Policy
            </h1>
            <p className="mt-1 text-sm text-fg-2">
              Effective Date: December 2026
            </p>
          </div>
          <Link
            href="/"
            className={buttonClasses({ variant: "secondary", size: "lg" })}
          >
            Back to Home
          </Link>
        </div>

        <div className="space-y-6 text-sm leading-6 text-fg-2">
          <section>
            <h2 className="text-section font-semibold text-fg">
              1. Overview
            </h2>
            <p className="mt-2">
              StudySpace OS (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or
              &ldquo;us&rdquo;) provides cloud-based reading room and study
              library management software across web and Android
              (&ldquo;Service&rdquo;). This Privacy Policy explains how
              information is collected, used, and protected when library
              operators, staff members, and authorized users access the Service.
            </p>
          </section>

          <section>
            <h2 className="text-section font-semibold text-fg">
              2. Information We Collect
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-fg">Account &amp; Staff Information:</strong> Name, email
                address, role, and encrypted authentication credentials required
                to sign in and enforce role-based access control.
              </li>
              <li>
                <strong className="text-fg">Library Operations Data:</strong> Seat layouts,
                membership plans, payment receipts, attendance logs, expense
                records, and student/member details entered by the subscribing
                library operator.
              </li>
              <li>
                <strong className="text-fg">Technical &amp; Security Data:</strong> Essential
                session cookies/tokens, IP/request metadata, and immutable audit
                logs used to protect multi-tenant accounts and prevent
                unauthorized access.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-section font-semibold text-fg">
              3. How We Use Information
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                Deliver core library operations (seat allocation, admissions,
                renewals, fee tracking, attendance, and reporting).
              </li>
              <li>
                Authenticate users, isolate tenant data, and maintain financial
                and security audit trails.
              </li>
              <li>
                Diagnose errors, maintain uptime, and respond to support
                requests.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-section font-semibold text-fg">
              4. Data Sharing &amp; Advertising
            </h2>
            <p className="mt-2">
              We do <strong className="text-fg">not</strong> sell personal data, and we do{" "}
              <strong className="text-fg">not</strong> include third-party advertising SDKs or
              cross-app tracking in StudySpace OS. Data is processed only by
              infrastructure providers necessary to host the application and
              database securely.
            </p>
          </section>

          <section>
            <h2 className="text-section font-semibold text-fg">
              5. Data Security
            </h2>
            <p className="mt-2">
              All network traffic between the Android app, web browser, and our
              servers is encrypted in transit using HTTPS/TLS. Tenant records
              are logically isolated per organization, passwords and PINs are
              cryptographically hashed, and sensitive actions are recorded in an
              append-only audit log.
            </p>
          </section>

          <section>
            <h2 className="text-section font-semibold text-fg">
              6. Data Retention &amp; Deletion Requests
            </h2>
            <p className="mt-2">
              Library operators manage their member records directly within the
              Service. Account holders or individuals whose data is stored by a
              subscribing library may request correction or deletion of their
              account or personal data by contacting us at{" "}
              <a
                href="mailto:support@studyspaceos.com"
                className="font-medium text-accent underline"
              >
                support@studyspaceos.com
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
