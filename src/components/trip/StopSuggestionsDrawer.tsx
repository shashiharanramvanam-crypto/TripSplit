import type React from 'react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import {
  X,
  Compass,
  Utensils,
  Coffee,
  BedDouble,
  Star,
  ExternalLink,
  Search,
  Clock,
  Lightbulb,
  ChevronDown,
  ChevronUp,
  MapPin,
} from 'lucide-react';
import { fetchExplorePlaces, fetchStopSuggestions } from '../../lib/api/tripService';
import {
  buildExploreCacheKey,
  filterAndSortExplorePlaces,
  formatDistanceKm,
  formatPriceLevel,
  haversineDistanceKm,
} from '../../lib/explore/helpers';
import {
  EXPLORE_CATEGORIES,
  type CurrencyCode,
  type ExploreCategory,
  type ExplorePlacesResponse,
  type ExploreSortBy,
  type Stop,
  type StopSuggestion,
  type TravelMode,
} from '../../types/trip';

interface StopSuggestionsDrawerProps {
  open: boolean;
  onClose: () => void;
  stop: Stop | null;
  nextStopName?: string;
  travelMode?: TravelMode;
  currencyCode?: CurrencyCode;
}

const CATEGORY_ICON: Record<ExploreCategory, React.ComponentType<{ className?: string }>> = {
  attractions: Compass,
  food: Utensils,
  cafes: Coffee,
  stays: BedDouble,
};

export function StopSuggestionsDrawer({
  open,
  onClose,
  stop,
  nextStopName,
  travelMode,
  currencyCode = 'INR',
}: StopSuggestionsDrawerProps) {
  const [activeCategory, setActiveCategory] = useState<ExploreCategory>('attractions');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ExploreSortBy>('rating');
  const [widerByTab, setWiderByTab] = useState<Record<string, boolean>>({});

  // In-session client caches so switching tabs or reopening a stop costs zero extra API calls
  const [placesCache, setPlacesCache] = useState<Record<string, ExplorePlacesResponse>>({});
  const [loadingPlacesKey, setLoadingPlacesKey] = useState<string | null>(null);
  const [placesError, setPlacesError] = useState<string | null>(null);

  const [briefingCache, setBriefingCache] = useState<Record<string, StopSuggestion>>({});
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingOpen, setBriefingOpen] = useState(true);

  const titleId = useId();
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const categoryTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const stopIdentity = stop
    ? `${stop.id}:${stop.name}:${stop.lat ?? 'na'}:${stop.lng ?? 'na'}`
    : '';
  const briefingKey = stop
    ? `${stop.name.toLowerCase()}::${(nextStopName ?? '').toLowerCase()}::${travelMode ?? ''}`
    : '';
  const tabWiderKey = stop ? `${stop.id}::${activeCategory}` : '';
  const isWiderRequested = Boolean(widerByTab[tabWiderKey]);
  const activeCacheKey = stop
    ? buildExploreCacheKey(stopIdentity, activeCategory, isWiderRequested)
    : '';

  // Reset tab & search when opening a different stop
  useEffect(() => {
    if (open && stop) {
      setActiveCategory('attractions');
      setSearchQuery('');
      setSortBy('rating');
      setPlacesError(null);
      setBriefingOpen(true);
    }
  }, [open, stop?.id]);

  // Focus trap, Escape key, scroll lock & focus restoration
  useFocusTrap(drawerRef, open && Boolean(stop), onClose, closeBtnRef);

  // 1. Fetch AI / curated Group Travel Briefing once per stop
  useEffect(() => {
    if (!open || !stop || !briefingKey) return;
    if (briefingCache[briefingKey]) {
      setBriefingLoading(false);
      return;
    }

    let cancelled = false;
    setBriefingLoading(true);
    fetchStopSuggestions({
      stopName: stop.name,
      nextStopName,
      travelMode,
    })
      .then((res) => {
        if (!cancelled) {
          setBriefingCache((prev) => ({ ...prev, [briefingKey]: res }));
        }
      })
      .catch(() => {
        // Keep drawer clean even if briefing call fails
      })
      .finally(() => {
        if (!cancelled) setBriefingLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, stop, nextStopName, travelMode, briefingKey, briefingCache]);

  // 2. Lazy per-tab Google Maps Places fetch (only loads active tab on demand)
  useEffect(() => {
    if (!open || !stop || !activeCacheKey) return;
    if (placesCache[activeCacheKey]) {
      setLoadingPlacesKey(null);
      setPlacesError(null);
      return;
    }

    let cancelled = false;
    setLoadingPlacesKey(activeCacheKey);
    setPlacesError(null);

    fetchExplorePlaces({
      stopName: stop.name,
      category: activeCategory,
      lat: stop.lat,
      lng: stop.lng,
      wider: isWiderRequested,
    })
      .then((res) => {
        if (!cancelled) {
          setPlacesCache((prev) => ({ ...prev, [activeCacheKey]: res }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPlacesError(
            err instanceof Error ? err.message : `Unable to load nearby ${activeCategory}.`
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingPlacesKey((cur) => (cur === activeCacheKey ? null : cur));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, stop, activeCategory, isWiderRequested, activeCacheKey, placesCache]);

  const currentPlacesResponse = activeCacheKey ? placesCache[activeCacheKey] ?? null : null;
  const isLoadingPlaces = loadingPlacesKey === activeCacheKey && !currentPlacesResponse;
  const briefing = briefingKey ? briefingCache[briefingKey] ?? null : null;

  const visiblePlaces = useMemo(() => {
    if (!currentPlacesResponse) return [];
    return filterAndSortExplorePlaces(currentPlacesResponse.places, searchQuery, sortBy);
  }, [currentPlacesResponse, searchQuery, sortBy]);

  if (!open || !stop) return null;

  const hasCoords =
    typeof stop.lat === 'number' &&
    typeof stop.lng === 'number' &&
    Number.isFinite(stop.lat) &&
    Number.isFinite(stop.lng);

  const activeCategoryLabel =
    EXPLORE_CATEGORIES.find((c) => c.value === activeCategory)?.label ?? 'Places';

  const handleCategorySelect = (cat: ExploreCategory) => {
    setActiveCategory(cat);
    setSearchQuery('');
    setPlacesError(null);
  };

  const handleWiderSearch = () => {
    setWiderByTab((prev) => ({ ...prev, [tabWiderKey]: true }));
  };

  const handleCategoryKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % EXPLORE_CATEGORIES.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (idx - 1 + EXPLORE_CATEGORIES.length) % EXPLORE_CATEGORIES.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = EXPLORE_CATEGORIES.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      handleCategorySelect(EXPLORE_CATEGORIES[nextIdx].value);
      categoryTabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 dark:bg-black/75 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={drawerRef}
        tabIndex={-1}
        className="relative w-full sm:max-w-2xl h-full bg-white dark:bg-black border-l border-slate-200 dark:border-neutral-800 shadow-2xl flex flex-col transition-transform duration-200 ease-out focus:outline-none"
        data-testid="explore-drawer"
      >
        {/* Sticky Drawer Header */}
        <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-neutral-800 flex items-start justify-between gap-4 bg-white dark:bg-black">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-lg font-semibold tracking-tight text-slate-900 dark:text-neutral-100 truncate"
            >
              Explore {stop.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-neutral-400">
              <span className="capitalize">{stop.durationText || stop.stopType}</span>
              {hasCoords && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    {stop.lat!.toFixed(4)}, {stop.lng!.toFixed(4)}
                  </span>
                </>
              )}
              {nextStopName && travelMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">
                    Next: {nextStopName} ({travelMode})
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close explore drawer"
            className="p-2 -mr-1.5 rounded-lg text-slate-400 dark:text-neutral-400 hover:text-slate-700 dark:hover:text-neutral-100 hover:bg-slate-100 dark:hover:bg-neutral-900 transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Sticky Category Tabs */}
        <div
          className="shrink-0 px-5 sm:px-6 border-b border-slate-200 dark:border-neutral-800 bg-white dark:bg-black overflow-x-auto"
          role="tablist"
          aria-label="Explore place categories"
        >
          <div className="flex items-center gap-1 min-w-max">
            {EXPLORE_CATEGORIES.map((cat, idx) => {
              const Icon = CATEGORY_ICON[cat.value];
              const active = activeCategory === cat.value;
              return (
                <button
                  key={cat.value}
                  ref={(el) => {
                    categoryTabRefs.current[idx] = el;
                  }}
                  id={`explore-tab-${cat.value}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`explore-panel-${cat.value}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => handleCategorySelect(cat.value)}
                  onKeyDown={(e) => handleCategoryKeyDown(e, idx)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-indigo-600 dark:border-indigo-400 text-indigo-700 dark:text-indigo-300'
                      : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          id={`explore-panel-${activeCategory}`}
          role="tabpanel"
          aria-labelledby={`explore-tab-${activeCategory}`}
          className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-5"
        >
          {/* Collapsible Group Travel Briefing (Strictly Separate from Google Places) */}
          <section
            aria-label="Group travel briefing"
            className="border border-slate-200 dark:border-neutral-800 rounded-xl bg-slate-50/70 dark:bg-neutral-950"
          >
            <button
              type="button"
              onClick={() => setBriefingOpen((v) => !v)}
              aria-expanded={briefingOpen}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Lightbulb
                  className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-slate-900 dark:text-neutral-100">
                    Group travel brief
                  </span>
                  <span className="ml-2 text-[11px] text-slate-500 dark:text-neutral-400">
                    {briefing
                      ? briefing.source === 'gemini'
                        ? 'AI logistics & timing'
                        : 'Curated logistics'
                      : 'Loading tips...'}
                  </span>
                </div>
              </div>
              {briefingOpen ? (
                <ChevronUp className="w-4 h-4 text-slate-400 dark:text-neutral-500 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 dark:text-neutral-500 shrink-0" />
              )}
            </button>

            {briefingOpen && (
              <div className="px-4 pb-3.5 pt-0.5 space-y-2.5 border-t border-slate-200/70 dark:border-neutral-800/80">
                {briefingLoading && !briefing && (
                  <div className="space-y-2 pt-2 animate-pulse">
                    <div className="h-3.5 w-3/4 bg-slate-200 dark:bg-neutral-900 rounded" />
                    <div className="h-3.5 w-full bg-slate-200 dark:bg-neutral-900 rounded" />
                  </div>
                )}

                {briefing && (
                  <div className="pt-2 space-y-2 text-xs leading-relaxed">
                    {briefing.estimatedTravelTime && (
                      <p className="flex items-start gap-2 text-indigo-900 dark:text-indigo-200">
                        <Clock
                          className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{briefing.estimatedTravelTime}</span>
                      </p>
                    )}
                    <p className="text-slate-600 dark:text-neutral-300">{briefing.travelTip}</p>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Local Filter & Sort Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search
                className="w-3.5 h-3.5 text-slate-400 dark:text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Filter ${activeCategoryLabel.toLowerCase()}...`}
                aria-label={`Filter ${activeCategoryLabel}`}
                className="w-full pl-8 pr-8 py-2 text-xs bg-white dark:bg-black text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 border border-slate-200 dark:border-neutral-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 dark:focus:border-indigo-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-neutral-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
              {currentPlacesResponse && currentPlacesResponse.source === 'google_places' && (
                <span className="text-[11px] font-mono-num text-slate-500 dark:text-neutral-400 whitespace-nowrap">
                  {searchQuery.trim()
                    ? `${visiblePlaces.length} of ${currentPlacesResponse.places.length}`
                    : `${visiblePlaces.length} places`}
                </span>
              )}

              <div
                className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-lg"
                role="group"
                aria-label="Sort places"
              >
                <button
                  type="button"
                  onClick={() => setSortBy('rating')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                    sortBy === 'rating'
                      ? 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-neutral-100 shadow-xs'
                      : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-200'
                  }`}
                >
                  Top rated
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy('reviews')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                    sortBy === 'reviews'
                      ? 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-neutral-100 shadow-xs'
                      : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-200'
                  }`}
                >
                  Most reviewed
                </button>
              </div>
            </div>
          </div>

          {/* Places List States */}
          {isLoadingPlaces && (
            <div className="divide-y divide-slate-200 dark:divide-neutral-800 border-t border-slate-200 dark:border-neutral-800">
              {[0, 1, 2, 3, 4].map((row) => (
                <div key={row} className="py-4 space-y-2 animate-pulse">
                  <div className="flex items-center justify-between gap-4">
                    <div className="h-4 w-48 bg-slate-200 dark:bg-neutral-900 rounded" />
                    <div className="h-3.5 w-16 bg-slate-100 dark:bg-neutral-900/70 rounded" />
                  </div>
                  <div className="h-3 w-64 bg-slate-100 dark:bg-neutral-900/70 rounded" />
                  <div className="h-3 w-5/6 bg-slate-100 dark:bg-neutral-900/60 rounded" />
                </div>
              ))}
            </div>
          )}

          {placesError && !isLoadingPlaces && (
            <div
              role="alert"
              className="p-4 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 rounded-xl"
            >
              {placesError}
            </div>
          )}

          {/* Quota / Unavailable Graceful Fallback (Shows AI / Curated Picks Separately) */}
          {!isLoadingPlaces &&
            currentPlacesResponse &&
            currentPlacesResponse.source === 'unavailable' && (
              <div className="space-y-4">
                <div className="p-4 text-xs text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 rounded-xl leading-relaxed">
                  {currentPlacesResponse.quotaExceeded
                    ? 'Google Maps daily quota has been reached for live place listings. Showing planning suggestions below instead.'
                    : 'Live Google Maps place listings are currently unavailable. Showing planning suggestions below instead.'}
                </div>

                {briefing && (
                  <div className="space-y-4 border-t border-slate-200 dark:border-neutral-800 pt-4">
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-neutral-100 mb-2">
                        Suggested spots in {stop.name}
                      </h3>
                      <ul className="space-y-1.5 text-sm text-slate-700 dark:text-neutral-300">
                        {briefing.placesToVisit.map((item, idx) => (
                          <li key={item} className="flex items-start gap-2">
                            <span className="font-mono-num text-xs text-slate-400 dark:text-neutral-500 mt-0.5">
                              0{idx + 1}.
                            </span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-neutral-800">
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-neutral-100 mb-2">
                        Local food to try
                      </h3>
                      <ul className="space-y-1.5 text-sm text-slate-700 dark:text-neutral-300">
                        {briefing.localFood.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <span className="text-slate-400 dark:text-neutral-500">·</span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            )}

          {/* Populated Google Maps Places Rows */}
          {!isLoadingPlaces &&
            currentPlacesResponse &&
            currentPlacesResponse.source === 'google_places' && (
              <>
                {visiblePlaces.length > 0 ? (
                  <ul
                    className="divide-y divide-slate-200 dark:divide-neutral-800 border-t border-b border-slate-200 dark:border-neutral-800"
                    data-testid="explore-places-list"
                  >
                    {visiblePlaces.map((place) => {
                      const priceStr = formatPriceLevel(place.priceLevel, currencyCode);
                      const distStr =
                        hasCoords &&
                        typeof place.lat === 'number' &&
                        typeof place.lng === 'number'
                          ? formatDistanceKm(
                              haversineDistanceKm(stop.lat!, stop.lng!, place.lat, place.lng)
                            )
                          : null;

                      return (
                        <li
                          key={place.id}
                          className="py-4 hover:bg-slate-50/70 dark:hover:bg-neutral-950/80 -mx-2 px-2 rounded-lg transition-colors"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100 leading-snug">
                                {place.name}
                              </h3>

                              {/* Zero-pill inline metadata line */}
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-neutral-400">
                                {place.rating !== null && (
                                  <span className="inline-flex items-center gap-1 font-mono-num text-slate-800 dark:text-neutral-200 font-medium">
                                    <Star
                                      className="w-3 h-3 text-amber-500 fill-amber-500"
                                      aria-hidden="true"
                                    />
                                    {place.rating.toFixed(1)}
                                    {place.userRatingCount !== null && (
                                      <span className="text-slate-400 dark:text-neutral-500 font-normal">
                                        ({place.userRatingCount.toLocaleString()})
                                      </span>
                                    )}
                                  </span>
                                )}

                                {place.categoryLabel && (
                                  <>
                                    {place.rating !== null && <span aria-hidden="true">·</span>}
                                    <span>{place.categoryLabel}</span>
                                  </>
                                )}

                                {priceStr && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono-num text-slate-700 dark:text-neutral-300">
                                      {priceStr}
                                    </span>
                                  </>
                                )}

                                {distStr && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono-num">{distStr}</span>
                                  </>
                                )}

                                {place.openNow !== null && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={
                                        place.openNow
                                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                          : 'text-slate-500 dark:text-neutral-500'
                                      }
                                    >
                                      {place.openNow ? 'Open now' : 'Closed'}
                                    </span>
                                  </>
                                )}
                              </div>

                              {place.summary && (
                                <p className="mt-1.5 text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
                                  {place.summary}
                                </p>
                              )}

                              {place.address && (
                                <p className="mt-1 text-xs text-slate-400 dark:text-neutral-500 flex items-start gap-1">
                                  <MapPin
                                    className="w-3 h-3 shrink-0 mt-0.5 text-slate-400 dark:text-neutral-600"
                                    aria-hidden="true"
                                  />
                                  <span>{place.address}</span>
                                </p>
                              )}
                            </div>

                            <a
                              href={place.googleMapsUri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 border border-slate-200 dark:border-neutral-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              <span>Maps</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : searchQuery.trim() ? (
                  <div className="py-10 text-center space-y-2 border-t border-slate-200 dark:border-neutral-800">
                    <p className="text-sm text-slate-700 dark:text-neutral-300">
                      No {activeCategoryLabel.toLowerCase()} match &ldquo;{searchQuery.trim()}&rdquo;.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Clear filter
                    </button>
                  </div>
                ) : (
                  <div className="py-10 text-center space-y-3 border-t border-slate-200 dark:border-neutral-800">
                    <p className="text-sm text-slate-700 dark:text-neutral-300">
                      No {activeCategoryLabel.toLowerCase()} found right around {stop.name}.
                    </p>
                    {!currentPlacesResponse.widerUsed && (
                      <button
                        type="button"
                        onClick={handleWiderSearch}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                      >
                        Search wider area
                      </button>
                    )}
                  </div>
                )}

                {visiblePlaces.length > 0 && !currentPlacesResponse.widerUsed && visiblePlaces.length < 4 && (
                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={handleWiderSearch}
                      className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      See more {activeCategoryLabel.toLowerCase()} in the wider area
                    </button>
                  </div>
                )}
              </>
            )}
        </div>

        {/* Sticky Footer with Clear Provenance Attribution */}
        <div className="shrink-0 px-5 sm:px-6 py-3 border-t border-slate-200 dark:border-neutral-800 bg-slate-50/80 dark:bg-black flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-neutral-500">
          <span>Place listings powered by Google</span>
          <span>Group brief shown separately</span>
        </div>
      </div>
    </div>
  );
}
