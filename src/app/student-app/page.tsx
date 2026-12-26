"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Inbox, Megaphone } from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { StudentAppSettingsCard } from "@/components/settings/StudentAppSettingsCard";

export default function StudentAppModulePage() {
  const router = useRouter();
  const { isAuthReady, sessionUser, hasUserPermission, showToast } = useStudySpace();

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canConfigure =
    authReady &&
    !isPlatformAdmin &&
    (hasUserPermission("STUDENT_APP_SETTINGS") || hasUserPermission("SETTINGS_MODIFY"));

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: [
        {
          id: "student-app-notices",
          label: "Notices & Broadcasts",
          icon: Megaphone,
          onClick: () => router.push("/notices"),
        },
        {
          id: "student-app-requests",
          label: "Student Requests",
          icon: Inbox,
          onClick: () => router.push("/requests"),
        },
        {
          id: "student-app-open-portal",
          label: "Open Student Portal",
          icon: ExternalLink,
          onClick: () => window.open("/student", "_blank", "noopener,noreferrer"),
        },
      ],
    },
    [router]
  );

  if (authReady && !canConfigure) {
    return (
      <AccessRestrictedCard
        title="Student App Restricted"
        description="Portal toggles, QR check-in rules, and payment gateway keys require Student App Settings permission."
        backHref="/dashboard"
        backLabel="Back to Dashboard"
      />
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      <div data-guide="student-app-header">
      <PageHeader
        title="Student App"
        subtitle="Configure the student portal, QR check-in rules, in-app features, and payment options."
        hideOnMobile
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/notices"
              className={buttonClasses({ variant: "secondary", size: "sm" })}
            >
              <Megaphone className="w-4 h-4 text-fg-2" />
              <span>Notices</span>
            </Link>
            <Link
              href="/requests"
              className={buttonClasses({ variant: "secondary", size: "sm" })}
            >
              <Inbox className="w-4 h-4 text-fg-2" />
              <span>Requests</span>
            </Link>
            <Link
              href="/student"
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses({ variant: "primary", size: "sm" })}
            >
              <ExternalLink className="w-4 h-4" />
              <span>Open Student Portal</span>
            </Link>
          </div>
        }
      />
      </div>

      <StudentAppSettingsCard
        canConfigure={canConfigure}
        showToast={showToast}
      />
    </div>
  );
}
