import Link from "next/link";
import type { Metadata } from "next";
import { buttonClasses } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Terms of Service — StudySpace",
  description:
    "Terms of Service for StudySpace study library management software.",
};

export default function TermsOfServicePage() {
  return (
    <main className="min-h-screen bg-page text-fg px-4 py-10 sm:py-14">
      <div className="mx-auto max-w-3xl rounded-container border border-line bg-surface p-6 sm:p-10 elevation-1">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-6">
          <div>
            <p className="text-overline font-semibold uppercase tracking-wider text-accent">
              StudySpace
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
              Terms of Service
            </h1>
            <p className="mt-1 text-sm text-fg-2">
              Effective Date: December 2026
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/privacy"
              className={buttonClasses({ variant: "ghost", size: "lg" })}
            >
              Privacy Policy
            </Link>
            <Link
              href="/"
              className={buttonClasses({ variant: "secondary", size: "lg" })}
            >
              Back to Home
            </Link>
          </div>
        </div>

        <div className="space-y-6 text-sm leading-6 text-fg-2">
          <section>
            <h2 className="text-section font-semibold text-fg">
              1. Acceptance of Terms
            </h2>
            <p className="mt-2">
              By creating a workspace, signing in (including via Google Sign-In),
              or using StudySpace (&ldquo;Service&rdquo;), you agree to these
              Terms of Service on behalf of yourself and the reading room or
              study library organization you represent.
            </p>
          </section>

          <section>
            <h2 className="text-section font-semibold text-fg">
              2. Account &amp; Workspace Responsibilities
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                Library owners are responsible for staff access permissions,
                student records, fee receipts, and compliance with applicable
                local laws and privacy notices.
              </li>
              <li>
                You agree to keep login credentials, Owner Security PINs, and
                linked Google accounts secure and not share unauthorized access.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-section font-semibold text-fg">
              3. Subscriptions, GST &amp; Billing
            </h2>
            <p className="mt-2">
              Paid SaaS plans (SAC <span className="font-mono text-fg">998315</span>),
              seat top-ups, add-ons, and renewals are billed in Indian Rupees
              inclusive of 18% GST through authorized payment partners.
              Subscribing libraries that provide a valid 15-character GSTIN and
              billing state receive Rule 46 compliant B2B Tax Invoices
              (CGST 9% + SGST 9% intra-state, or IGST 18% inter-state) eligible
              for Input Tax Credit. Reading rooms collecting student fees above
              applicable statutory GST thresholds remain solely responsible for
              configuring their branch GSTIN and remitting collected taxes.
            </p>
          </section>

          <section>
            <h2 className="text-section font-semibold text-fg">
              4. Acceptable Use &amp; Service Availability
            </h2>
            <p className="mt-2">
              You may not attempt to bypass tenant isolation, probe internal
              endpoints, automate abusive traffic, or store unlawful content. We
              strive for reliable uptime and may perform scheduled maintenance
              or security updates without notice when required to protect
              customer data.
            </p>
          </section>

          <section>
            <h2 className="text-section font-semibold text-fg">
              5. Data Ownership &amp; Termination
            </h2>
            <p className="mt-2">
              Subscribing libraries retain ownership of their member, payment,
              and operational records. You may cancel your subscription at any
              time from Billing &amp; Subscription settings or request account
              assistance at{" "}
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
