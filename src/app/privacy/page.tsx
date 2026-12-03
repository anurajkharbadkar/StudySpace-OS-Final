import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — StudySpace OS",
  description:
    "Privacy Policy for StudySpace OS web and Android applications.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#f8fafc] text-slate-900 px-4 py-10 sm:py-14">
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              StudySpace OS
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Privacy Policy
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Effective Date: December 2026
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Back to Home
          </Link>
        </div>

        <div className="space-y-6 text-sm leading-6 text-slate-700">
          <section>
            <h2 className="text-base font-semibold text-slate-900">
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
            <h2 className="text-base font-semibold text-slate-900">
              2. Information We Collect
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong>Account &amp; Staff Information:</strong> Name, email
                address, role, and encrypted authentication credentials required
                to sign in and enforce role-based access control.
              </li>
              <li>
                <strong>Library Operations Data:</strong> Seat layouts,
                membership plans, payment receipts, attendance logs, expense
                records, and student/member details entered by the subscribing
                library operator.
              </li>
              <li>
                <strong>Technical &amp; Security Data:</strong> Essential
                session cookies/tokens, IP/request metadata, and immutable audit
                logs used to protect multi-tenant accounts and prevent
                unauthorized access.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900">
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
            <h2 className="text-base font-semibold text-slate-900">
              4. Data Sharing &amp; Advertising
            </h2>
            <p className="mt-2">
              We do <strong>not</strong> sell personal data, and we do{" "}
              <strong>not</strong> include third-party advertising SDKs or
              cross-app tracking in StudySpace OS. Data is processed only by
              infrastructure providers necessary to host the application and
              database securely.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-slate-900">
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
            <h2 className="text-base font-semibold text-slate-900">
              6. Data Retention &amp; Deletion Requests
            </h2>
            <p className="mt-2">
              Library operators manage their member records directly within the
              Service. Account holders or individuals whose data is stored by a
              subscribing library may request correction or deletion of their
              account or personal data by contacting us at{" "}
              <a
                href="mailto:support@studyspaceos.com"
                className="font-medium text-indigo-600 underline"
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
