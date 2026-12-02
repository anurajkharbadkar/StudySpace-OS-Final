"use client";

import React from "react";
import { Search } from "lucide-react";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  endAdornment?: React.ReactNode;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  autoFocus = false,
  endAdornment,
  className = "",
}: SearchInputProps) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className={`w-full min-h-[44px] pl-9 ${
          endAdornment ? "pr-28" : "pr-4"
        } py-2.5 bg-white rounded-xl border border-[#E2E8F0] focus:border-[#00A896] focus:ring-1 focus:ring-[#00A896] text-[#0D2137] placeholder-[#94A3B8] text-base sm:text-sm font-medium shadow-2xs transition-colors outline-none`}
      />
      {endAdornment && <div className="absolute right-2">{endAdornment}</div>}
    </div>
  );
}
