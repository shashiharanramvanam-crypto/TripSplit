import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Check } from 'lucide-react';
import { useAutocompleteSuggestions, type ResolvedPlace } from '../../hooks/useAutocompleteSuggestions';

interface PlaceAutocompleteInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onSelectPlace: (place: ResolvedPlace) => void;
  coords?: { lat: number | null; lng: number | null };
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function PlaceAutocompleteInput({
  id,
  value,
  onChange,
  onSelectPlace,
  coords,
  placeholder,
  className,
  disabled,
}: PlaceAutocompleteInputProps) {
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [resolving, setResolving] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const suppressQueryRef = useRef(false);

  const queryEnabled = focused && !suppressQueryRef.current && !disabled;
  const { suggestions, isLoading, selectSuggestion, resetSession } =
    useAutocompleteSuggestions(value, queryEnabled);

  const showDropdown = focused && !disabled && (suggestions.length > 0 || isLoading);
  const hasCoords =
    typeof coords?.lat === 'number' &&
    typeof coords?.lng === 'number' &&
    Number.isFinite(coords.lat) &&
    Number.isFinite(coords.lng);

  useEffect(() => {
    setActiveIndex(-1);
  }, [suggestions]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleChoose = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    setResolving(true);
    suppressQueryRef.current = true;
    const resolved = await selectSuggestion(suggestion);
    setResolving(false);
    setFocused(false);

    if (resolved) {
      onChange(resolved.name);
      onSelectPlace(resolved);
    } else {
      const fallbackText =
        suggestion.placePrediction?.mainText?.text ||
        suggestion.placePrediction?.text?.text ||
        value;
      onChange(fallbackText);
      resetSession();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      void handleChoose(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      setFocused(false);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          aria-controls={`${id}-listbox`}
          autoComplete="off"
          disabled={disabled}
          value={value}
          onFocus={() => {
            suppressQueryRef.current = false;
            setFocused(true);
          }}
          onChange={(e) => {
            suppressQueryRef.current = false;
            onChange(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`${className ?? ''} pr-9`}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
          {isLoading || resolving ? (
            <Loader2 className="w-4 h-4 text-indigo-500 animate-spin" aria-hidden="true" />
          ) : hasCoords ? (
            <Check className="w-4 h-4 text-emerald-500" aria-label="Coordinates pinned" />
          ) : (
            <MapPin className="w-4 h-4 text-slate-400 dark:text-neutral-500" aria-hidden="true" />
          )}
        </span>
      </div>

      {showDropdown && (
        <div
          id={`${id}-listbox`}
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 z-50 bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl shadow-xl overflow-hidden"
        >
          {isLoading && suggestions.length === 0 ? (
            <div className="px-3.5 py-2.5 text-xs text-slate-500 dark:text-neutral-400 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
              Searching places worldwide...
            </div>
          ) : (
            <ul className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-neutral-900">
              {suggestions.map((s, idx) => {
                const pred = s.placePrediction;
                if (!pred) return null;
                const main = pred.mainText?.text || pred.text?.text || '';
                const secondary = pred.secondaryText?.text || '';
                const isActive = idx === activeIndex;
                return (
                  <li key={pred.placeId || `${main}-${secondary}`} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        void handleChoose(s);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 transition-colors ${
                        isActive
                          ? 'bg-indigo-50 dark:bg-indigo-950/60'
                          : 'hover:bg-slate-50 dark:hover:bg-neutral-900'
                      }`}
                    >
                      <MapPin className="w-4 h-4 text-indigo-500 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-neutral-100 truncate">
                          {main}
                        </p>
                        {secondary && (
                          <p className="text-xs text-slate-500 dark:text-neutral-400 truncate">
                            {secondary}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-black border-t border-slate-100 dark:border-neutral-900 flex items-center justify-between text-[10px] text-slate-400 dark:text-neutral-500">
            <span>Towns, villages, landmarks &amp; stations</span>
            <span className="font-medium">Powered by Google</span>
          </div>
        </div>
      )}
    </div>
  );
}
