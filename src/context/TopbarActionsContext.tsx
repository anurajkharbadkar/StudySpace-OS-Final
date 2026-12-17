"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export interface TopbarMenuItem {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  onClick: () => void;
}

export interface MobileFabAction {
  label: string;
  href?: string;
  onClick?: () => void;
  hidden?: boolean;
}

export type ChromeMode = "default" | "focused-mobile" | "fullscreen";

export interface MobilePageActionsConfig {
  menuItems?: TopbarMenuItem[];
  fab?: MobileFabAction | null;
  hideMobileSearch?: boolean;
  chromeMode?: ChromeMode;
}

interface TopbarActionsContextValue {
  config: MobilePageActionsConfig;
  setConfig: (next: MobilePageActionsConfig) => void;
}

const TopbarActionsContext = createContext<TopbarActionsContextValue | null>(
  null
);

export function TopbarActionsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [config, setConfigState] = useState<MobilePageActionsConfig>({});

  const setConfig = useCallback((next: MobilePageActionsConfig) => {
    setConfigState(next);
  }, []);

  return (
    <TopbarActionsContext.Provider value={{ config, setConfig }}>
      {children}
    </TopbarActionsContext.Provider>
  );
}

export function useOptionalTopbarActions() {
  return useContext(TopbarActionsContext);
}

/**
 * Registers mobile-only Topbar overflow menu items, FAB (+), and search visibility
 * for the current page, and automatically clears them on unmount.
 */
export function useRegisterMobileActions(
  config: MobilePageActionsConfig,
  deps: React.DependencyList
) {
  const ctx = useOptionalTopbarActions();
  const setConfig = ctx?.setConfig;

  useEffect(() => {
    if (!setConfig) return;
    setConfig(config);
    return () => setConfig({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setConfig, ...deps]);
}
