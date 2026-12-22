import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { isDepartmentActive } from '../../lib/scheduling';
import type { Department } from '../../types';

interface SearchableDepartmentSelectProps {
  departments: Department[];
  value: string;
  onChange: (departmentId: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  allowInactive?: boolean;
  id?: string;
  ariaLabel?: string;
}

export function SearchableDepartmentSelect({
  departments,
  value,
  onChange,
  placeholder = 'Select Medical Department',
  disabled = false,
  required = false,
  error,
  allowInactive = true,
  id,
  ariaLabel = 'Medical Department',
}: SearchableDepartmentSelectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const visibleDepartments = useMemo(() => {
    const base = allowInactive
      ? departments
      : departments.filter((d) => isDepartmentActive(d));
    // Sort alphabetically for effortless scanning across all 24 departments
    return [...base].sort((a, b) => a.name.localeCompare(b.name));
  }, [departments, allowInactive]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleDepartments;
    return visibleDepartments.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        (d.description || '').toLowerCase().includes(q)
    );
  }, [visibleDepartments, query]);

  const selectedDept = useMemo(
    () => departments.find((d) => d.id === value) || null,
    [departments, value]
  );

  // Reset highlight whenever search results change
  useEffect(() => {
    setHighlightedIndex(0);
  }, [query, open]);

  // Focus search box when dropdown opens
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Close on outside click or touch
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open]);

  const selectDept = (dept: Department) => {
    onChange(dept.id);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setQuery('');
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
      );
      return;
    }
    if (e.key === 'Enter' && filtered[highlightedIndex]) {
      e.preventDefault();
      selectDept(filtered[highlightedIndex]);
    }
  };

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      {/* Hidden native input keeps HTML form required validation active */}
      <input
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        value={value}
        required={required}
        onChange={() => undefined}
      />

      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
        }}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border bg-white/95 px-3 py-2 text-left text-sm transition-all duration-150 focus:outline-none focus:ring-2 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
          error
            ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200/70'
            : open
            ? 'border-[#2563EB] ring-2 ring-[#06B6D4]/25 shadow-sm'
            : 'border-slate-200/90 hover:border-[#38BDF8]/80 focus:border-[#2563EB] focus:ring-[#06B6D4]/20'
        }`}
      >
        <span
          className={`truncate ${
            selectedDept ? 'text-[#071530] font-medium' : 'text-slate-400'
          }`}
        >
          {selectedDept
            ? `${selectedDept.name}${
                !isDepartmentActive(selectedDept) ? ' (Inactive)' : ''
              }`
            : placeholder}
        </span>

        <span className="flex items-center gap-1 shrink-0">
          {selectedDept && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear selected department"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
                setQuery('');
              }}
              className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
              open ? 'rotate-180 text-[#1D4ED8]' : ''
            }`}
          />
        </span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute z-50 left-0 right-0 mt-1.5 rounded-xl border border-slate-200 bg-white shadow-[0_18px_42px_rgba(7,21,48,0.18)] overflow-hidden"
        >
          <div className="p-2 border-b border-slate-100 bg-slate-50/80">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search departments..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-7 py-1.5 text-xs text-[#071530] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#06B6D4]/20"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear department search"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto overscroll-contain divide-y divide-slate-50">
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                {visibleDepartments.length === 0
                  ? 'No departments available in the database.'
                  : `No departments match "${query}".`}
              </div>
            ) : (
              filtered.map((dept, idx) => {
                const isSelected = dept.id === value;
                const isHighlighted = idx === highlightedIndex;
                const active = isDepartmentActive(dept);
                return (
                  <button
                    key={dept.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => selectDept(dept)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/90 text-[#1D4ED8]'
                        : isHighlighted
                        ? 'bg-slate-50 text-[#071530]'
                        : 'text-[#071530] hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`truncate ${isSelected ? 'font-semibold' : 'font-medium'}`}>
                          {dept.name}
                        </span>
                        {!active && (
                          <span className="text-[10px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded px-1 py-0.5 shrink-0">
                            Inactive
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400 truncate">
                        {dept.id}
                        {dept.floor ? ` · ${dept.floor}` : ''}
                      </div>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          <div className="px-3 py-1.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-[10px] text-slate-500">
            <span>
              {filtered.length} of {visibleDepartments.length} department
              {visibleDepartments.length === 1 ? '' : 's'}
            </span>
            <span>Use ↑↓ and Enter</span>
          </div>
        </div>
      )}

      {error && <p className="mt-1 text-[11px] text-rose-600">{error}</p>}
    </div>
  );
}
