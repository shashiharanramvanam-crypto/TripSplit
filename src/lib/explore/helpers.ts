import type { ExploreCategory, ExplorePlace, ExploreSortBy } from '../../types/trip.ts';

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

export function formatPriceLevel(
  priceLevel: string | null | undefined,
  currencyCode = 'INR'
): string | null {
  if (!priceLevel) return null;
  const sym = CURRENCY_SYMBOLS[currencyCode.toUpperCase()] ?? '$';
  switch (priceLevel) {
    case 'PRICE_LEVEL_FREE':
      return 'Free';
    case 'PRICE_LEVEL_INEXPENSIVE':
      return sym;
    case 'PRICE_LEVEL_MODERATE':
      return sym.repeat(2);
    case 'PRICE_LEVEL_EXPENSIVE':
      return sym.repeat(3);
    case 'PRICE_LEVEL_VERY_EXPENSIVE':
      return sym.repeat(4);
    default:
      return null;
  }
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceKm(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) {
    const meters = Math.max(50, Math.round((km * 1000) / 50) * 50);
    return `${meters} m`;
  }
  if (km < 100) {
    return `${km.toFixed(1)} km`;
  }
  return `${Math.round(km)} km`;
}

export function buildExploreCacheKey(
  stopKey: string,
  category: ExploreCategory,
  wider: boolean
): string {
  return `${stopKey.trim().toLowerCase()}::${category}::${wider ? 'wider' : 'local'}`;
}

export function filterAndSortExplorePlaces(
  places: ExplorePlace[],
  query: string,
  sortBy: ExploreSortBy
): ExplorePlace[] {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? places.filter((p) => {
        const hay = [p.name, p.categoryLabel, p.address, p.summary]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
    : places;

  return [...filtered].sort((a, b) => {
    const ratingA = a.rating ?? 0;
    const ratingB = b.rating ?? 0;
    const countA = a.userRatingCount ?? 0;
    const countB = b.userRatingCount ?? 0;

    if (sortBy === 'reviews') {
      if (countB !== countA) return countB - countA;
      if (ratingB !== ratingA) return ratingB - ratingA;
      return a.name.localeCompare(b.name);
    }

    // Default: 'rating' — prioritize higher rating, tie-break on review volume
    if (ratingB !== ratingA) return ratingB - ratingA;
    if (countB !== countA) return countB - countA;
    return a.name.localeCompare(b.name);
  });
}
