import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';
import { StudySpaceProvider, useStudySpace } from '@/context/StudySpaceContext';
import { INITIAL_STUDENTS, INITIAL_SEATS, INITIAL_ATTENDANCE, INITIAL_PAYMENTS, INITIAL_DAILY_CLOSINGS, SHIFTS, PLANS } from '@/lib/mock-data';

export const STORAGE_KEY = 'studyspace_os_state_v1';

/**
 * Custom hook test harness to mount StudySpaceProvider in an isolated jsdom environment.
 */
export function setupStudySpaceHarness() {
  localStorage.clear();

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <StudySpaceProvider>{children}</StudySpaceProvider>
  );

  const hook = renderHook(() => useStudySpace(), { wrapper });

  return {
    ...hook,
    resetStorage: () => {
      localStorage.clear();
      act(() => {
        hook.result.current.resetAllData();
      });
    },
  };
}

export { act, cleanup, INITIAL_STUDENTS, INITIAL_SEATS, INITIAL_ATTENDANCE, INITIAL_PAYMENTS, INITIAL_DAILY_CLOSINGS, SHIFTS, PLANS };
