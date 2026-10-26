import React, { useState, useEffect, useRef } from 'react';

export interface SelectOption {
  id: string;
  name: string;
  code?: string;
  subtitle?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (id: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Type to search or select...',
  disabled = false,
  className = '',
  id
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync query text with selected value's label when value changes or options load
  const selectedOption = options.find(o => o.id === value);

  useEffect(() => {
    if (!isOpen) {
      setQuery(selectedOption ? selectedOption.name : '');
    }
  }, [value, selectedOption, isOpen]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setQuery(selectedOption ? selectedOption.name : '');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [selectedOption]);

  // Filter options based on query:
  // Priority 1: items starting with query (e.g. "Y" -> "Y...", "YE" -> "YE...")
  // Priority 2: items containing query anywhere
  const normalizedQuery = query.trim().toLowerCase();
  const filteredOptions = React.useMemo(() => {
    if (!normalizedQuery) return options;

    const startsWithMatches: SelectOption[] = [];
    const containsMatches: SelectOption[] = [];

    options.forEach(opt => {
      const lowerName = opt.name.toLowerCase();
      const lowerCode = opt.code ? opt.code.toLowerCase() : '';

      if (lowerName.startsWith(normalizedQuery) || lowerCode.startsWith(normalizedQuery)) {
        startsWithMatches.push(opt);
      } else if (lowerName.includes(normalizedQuery) || lowerCode.includes(normalizedQuery)) {
        containsMatches.push(opt);
      }
    });

    return [...startsWithMatches, ...containsMatches];
  }, [options, normalizedQuery]);

  // Keep highlighted index in bounds
  useEffect(() => {
    setHighlightedIndex(0);
  }, [filteredOptions.length]);

  const handleSelect = (opt: SelectOption) => {
    onChange(opt.id);
    setQuery(opt.name);
    setIsOpen(false);
    inputRef.current?.blur();
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setQuery('');
    setIsOpen(true);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev + 1) % (filteredOptions.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev - 1 + filteredOptions.length) % (filteredOptions.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredOptions[highlightedIndex]) {
        handleSelect(filteredOptions[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      setQuery(selectedOption ? selectedOption.name : '');
    }
  };

  const highlightMatch = (text: string, q: string) => {
    if (!q) return <span>{text}</span>;
    const lower = text.toLowerCase();
    const idx = lower.indexOf(q.toLowerCase());
    if (idx === -1) return <span>{text}</span>;
    const before = text.substring(0, idx);
    const match = text.substring(idx, idx + q.length);
    const after = text.substring(idx + q.length);
    return (
      <span>
        {before}
        <span className="text-amber-400 font-extrabold underline">{match}</span>
        {after}
      </span>
    );
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <div className="relative">
        <input
          id={id}
          ref={inputRef}
          type="text"
          disabled={disabled}
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            if (!disabled) {
              setIsOpen(true);
              // Select input text on focus to make retyping quick
              inputRef.current?.select();
            }
          }}
          onChange={e => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          className={`w-full bg-slate-900/60 border rounded-xl px-4 py-2.5 text-white pr-16 text-sm placeholder-slate-500 focus:outline-none transition-all ${
            isOpen 
              ? 'border-indigo-500 ring-2 ring-indigo-500/20' 
              : 'border-white/10 hover:border-white/20'
          } ${disabled ? 'opacity-50 cursor-not-allowed bg-slate-900/30' : ''}`}
        />

        {/* Action icons */}
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center space-x-1.5 text-slate-400">
          {value && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 hover:text-white rounded-md hover:bg-white/10 transition-colors"
              title="Clear selection"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              if (!disabled) {
                setIsOpen(!isOpen);
                inputRef.current?.focus();
              }
            }}
            className="p-1 hover:text-white transition-colors"
          >
            <svg
              className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Filtered Dropdown Menu */}
      {isOpen && !disabled && (
        <div className="absolute left-0 right-0 mt-1.5 bg-slate-900 border border-indigo-500/30 rounded-2xl shadow-2xl z-50 overflow-hidden max-h-60 flex flex-col backdrop-blur-xl animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="px-3 py-1.5 bg-white/[0.03] border-b border-white/5 flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider">
            <span>
              {normalizedQuery ? `Matching "${normalizedQuery}"` : 'All Options'}
            </span>
            <span className="font-mono text-indigo-400">
              {filteredOptions.length} available
            </span>
          </div>

          <div className="overflow-y-auto divide-y divide-white/5 flex-1">
            {filteredOptions.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No matching results for <strong className="text-white">"{query}"</strong>
              </div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.id === value;
                const isHighlighted = idx === highlightedIndex;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelect(opt)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`w-full text-left px-4 py-2.5 text-xs transition-colors flex items-center justify-between cursor-pointer ${
                      isHighlighted ? 'bg-indigo-600/30 text-white' : 'text-slate-200 hover:bg-white/5'
                    } ${isSelected ? 'font-bold text-indigo-300' : ''}`}
                  >
                    <div className="flex flex-col">
                      <span className="tracking-wide">
                        {highlightMatch(opt.name, normalizedQuery)}
                      </span>
                      {opt.subtitle && (
                        <span className="text-[10px] text-slate-400 font-normal">
                          {opt.subtitle}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center space-x-2">
                      {opt.code && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                          {opt.code}
                        </span>
                      )}
                      {isSelected && (
                        <span className="text-indigo-400 text-xs font-bold">✓</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SearchableSelect;
