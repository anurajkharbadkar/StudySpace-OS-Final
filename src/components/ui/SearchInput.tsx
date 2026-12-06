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
        className={`w-full min-h-[36px] pl-9 ${
          endAdornment ? "pr-28" : "pr-3.5"
        } py-1.5 bg-[#F1F5F9] dark:bg-slate-800/80 rounded-xl border border-transparent focus:bg-white dark:focus:bg-slate-900 focus:border-[#00A896] text-[#0D2137] dark:text-slate-100 placeholder-[#64748B] dark:placeholder-slate-400 text-base sm:text-xs font-medium transition-colors outline-none`}
      />
      {endAdornment && <div className="absolute right-2">{endAdornment}</div>}
    </div>
  );
}
