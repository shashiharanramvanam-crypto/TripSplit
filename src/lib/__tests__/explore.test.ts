import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExploreCacheKey,
  filterAndSortExplorePlaces,
  formatDistanceKm,
  formatPriceLevel,
  haversineDistanceKm,
} from '../explore/helpers.ts';
import type { ExplorePlace } from '../../types/trip.ts';

const SAMPLE_PLACES: ExplorePlace[] = [
  {
    id: 'p1',
    name: 'Amber Palace',
    categoryLabel: 'Historical landmark',
    address: 'Devisinghpura, Amer, Jaipur',
    rating: 4.6,
    userRatingCount: 158000,
    priceLevel: 'PRICE_LEVEL_INEXPENSIVE',
    openNow: true,
    summary: 'Hilltop sandstone and marble fort overlooking Maota Lake.',
    googleMapsUri: 'https://maps.google.com/?cid=1',
    lat: 26.9855,
    lng: 75.8513,
  },
  {
    id: 'p2',
    name: 'Panna Meena ka Kund',
    categoryLabel: 'Heritage stepwell',
    address: 'Near Amber Fort, Jaipur',
    rating: 4.8,
    userRatingCount: 4200,
    priceLevel: 'PRICE_LEVEL_FREE',
    openNow: true,
    summary: '16th-century symmetrical geometric stepwell.',
    googleMapsUri: 'https://maps.google.com/?cid=2',
    lat: 26.9882,
    lng: 75.8529,
  },
  {
    id: 'p3',
    name: 'Hawa Mahal',
    categoryLabel: 'Palace',
    address: 'Badi Choupar, Jaipur',
    rating: 4.5,
    userRatingCount: 185000,
    priceLevel: null,
    openNow: false,
    summary: 'Iconic five-story pink sandstone facade.',
    googleMapsUri: 'https://maps.google.com/?cid=3',
    lat: 26.9239,
    lng: 75.8267,
  },
];

describe('Explore helper functions', () => {
  it('formats Google price levels using the active trip currency symbol', () => {
    assert.equal(formatPriceLevel('PRICE_LEVEL_FREE', 'INR'), 'Free');
    assert.equal(formatPriceLevel('PRICE_LEVEL_INEXPENSIVE', 'INR'), '₹');
    assert.equal(formatPriceLevel('PRICE_LEVEL_MODERATE', 'INR'), '₹₹');
    assert.equal(formatPriceLevel('PRICE_LEVEL_EXPENSIVE', 'USD'), '$$$');
    assert.equal(formatPriceLevel('PRICE_LEVEL_VERY_EXPENSIVE', 'EUR'), '€€€€');
    assert.equal(formatPriceLevel(null, 'INR'), null);
  });

  it('computes accurate Haversine distance and formats meters vs kilometers', () => {
    // Jaipur City Center (26.9124, 75.7873) to Amber Palace (26.9855, 75.8513) is ~10.3 km
    const km = haversineDistanceKm(26.9124, 75.7873, 26.9855, 75.8513);
    assert.ok(km > 9 && km < 12, `Expected ~10.3 km, got ${km}`);
    assert.equal(formatDistanceKm(0.42), '400 m');
    assert.equal(formatDistanceKm(3.46), '3.5 km');
    assert.equal(formatDistanceKm(142.8), '143 km');
  });

  it('filters by name/category/address/summary and sorts deterministically by rating or reviews', () => {
    const byRating = filterAndSortExplorePlaces(SAMPLE_PLACES, '', 'rating');
    assert.deepEqual(
      byRating.map((p) => p.id),
      ['p2', 'p1', 'p3']
    );

    const byReviews = filterAndSortExplorePlaces(SAMPLE_PLACES, '', 'reviews');
    assert.deepEqual(
      byReviews.map((p) => p.id),
      ['p3', 'p1', 'p2']
    );

    const filtered = filterAndSortExplorePlaces(SAMPLE_PLACES, 'stepwell', 'rating');
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, 'p2');
  });

  it('normalizes cache keys consistently across case and search scope', () => {
    assert.equal(
      buildExploreCacheKey(' Jaipur ', 'attractions', false),
      'jaipur::attractions::local'
    );
    assert.equal(
      buildExploreCacheKey('Jaipur', 'stays', true),
      'jaipur::stays::wider'
    );
  });
});
