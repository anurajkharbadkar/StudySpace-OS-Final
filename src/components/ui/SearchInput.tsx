"use client";

import React from "react";
import { Search } from "lucide-react";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  endAdornment?: React.ReactNode;
  endAdornmentMobileOnly?: boolean;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  autoFocus = false,
  endAdornment,
  endAdornmentMobileOnly = false,
  className = "",
}: SearchInputProps) {
  const paddingRightClass = endAdornment
    ? endAdornmentMobileOnly
      ? "pr-24 lg:pr-3"
      : "pr-24"
    : "pr-3";

  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className={`w-full min-h-[44px] lg:min-h-[38px] pl-9 ${paddingRightClass} py-1.5 bg-[#F1F5F9] dark:bg-slate-800/80 rounded-lg border border-transparent focus:bg-white dark:focus:bg-slate-900 focus:border-[#CBD5E1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A896] text-[#0D2137] dark:text-slate-100 placeholder-[#64748B] dark:placeholder-slate-400 text-base sm:text-xs font-medium transition-colors`}
      />
      {endAdornment && (
        <div className={`absolute right-2 ${endAdornmentMobileOnly ? "lg:hidden" : ""}`}>
          {endAdornment}
        </div>
      )}
    </div>
  );
}
