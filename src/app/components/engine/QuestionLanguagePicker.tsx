import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronUp, Globe, Search } from 'lucide-react';
import {
  QUESTION_LANGUAGE_OPTIONS,
  SAME_AS_CONTENT_LANGUAGE,
  normalizeQuestionLanguage,
} from '../../../utils/questionLanguages';

export interface QuestionLanguagePickerProps {
  value: string;
  onChange: (languageName: string) => void;
  disabled?: boolean;
}

export const QuestionLanguagePicker: React.FC<QuestionLanguagePickerProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selectedName = normalizeQuestionLanguage(value);
  const selectedOption =
    QUESTION_LANGUAGE_OPTIONS.find(
      opt => opt.name.toLowerCase() === selectedName.toLowerCase(),
    ) ?? QUESTION_LANGUAGE_OPTIONS[0];

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QUESTION_LANGUAGE_OPTIONS;
    return QUESTION_LANGUAGE_OPTIONS.filter(
      opt =>
        opt.name.toLowerCase().includes(q) ||
        opt.code.toLowerCase().includes(q) ||
        Boolean(opt.nativeName && opt.nativeName.toLowerCase().includes(q)),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      searchRef.current?.focus();
    });
    const handleOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative" data-engine-question-language-picker>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Question language"
        data-engine-question-language-trigger
        onClick={() => {
          if (disabled) return;
          setOpen(prev => {
            if (!prev) setQuery('');
            return !prev;
          });
        }}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-white/15 bg-black/40 px-3 text-left text-xs font-medium text-white transition-colors hover:border-violet-400/45 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/25 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Globe size={13} className="shrink-0 text-violet-300" />
          <span className="truncate font-semibold text-slate-100">
            {selectedOption.name}
          </span>
          {selectedOption.name === SAME_AS_CONTENT_LANGUAGE ? (
            <span className="hidden truncate text-[11px] text-slate-400 sm:inline">
              (Default)
            </span>
          ) : selectedOption.nativeName ? (
            <span className="truncate text-[11px] text-slate-400">
              ({selectedOption.nativeName})
            </span>
          ) : null}
        </span>
        <ChevronUp
          size={14}
          className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Select question language"
          data-engine-question-language-menu
          className="absolute bottom-full left-0 right-0 z-50 mb-1.5 overflow-hidden rounded-xl border border-white/15 bg-[#18181b] shadow-2xl"
        >
          <div className="flex items-center gap-2 border-b border-white/10 px-2.5 py-2">
            <Search size={13} className="shrink-0 text-slate-400" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search language (English, French, Spanish…)"
              className="w-full bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>
          <div className="max-h-52 overflow-y-auto p-1">
            {filteredOptions.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-xs text-slate-500">
                No matching language found
              </p>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected =
                  opt.name.toLowerCase() === selectedOption.name.toLowerCase();
                const showDividerAfterPinned =
                  !query.trim() &&
                  opt.pinned &&
                  filteredOptions[idx + 1] &&
                  !filteredOptions[idx + 1].pinned;
                return (
                  <React.Fragment key={opt.code}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-engine-question-language-option={opt.code}
                      onClick={() => {
                        onChange(opt.name);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-violet-500/15 font-semibold text-violet-200'
                          : 'text-slate-200 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <span className="min-w-0 truncate">
                        {opt.name}
                        {opt.nativeName && opt.code !== 'same_as_content' ? (
                          <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                            {opt.nativeName}
                          </span>
                        ) : null}
                      </span>
                      {isSelected && <Check size={13} className="shrink-0 text-violet-300" />}
                    </button>
                    {showDividerAfterPinned && (
                      <div className="my-1 border-t border-white/[0.07]" />
                    )}
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
