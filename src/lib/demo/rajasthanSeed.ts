import { allocateEqualSplit } from '../finance/calculator.ts';
import type { Expense, Member, RouteLeg, Stop, Trip, TripBundle } from '../../types/trip.ts';

export const DEMO_JOIN_CODE = 'RAJ-DEMO';

export function buildRajasthanDemoBundle(): TripBundle {
  const tripId = 'trip-raj-demo';

  const trip: Trip = {
    id: tripId,
    joinCode: DEMO_JOIN_CODE,
    name: 'Rajasthan Trip',
    origin: 'Delhi',
    destination: 'Udaipur',
    startDate: '2026-12-07',
    endDate: '2026-12-12',
    baseCurrency: 'INR',
    status: 'active',
    routeVersion: 3,
    isDemo: true,
    visibility: 'guest',
    createdAt: '2026-12-06T12:00:00.000Z',
  };

  const members: Member[] = [
    {
      id: 'mem-aman',
      tripId,
      name: 'Aman',
      role: 'admin',
      joinedAt: '2026-12-07T00:00:00.000Z',
      leftAt: null,
      isActive: true,
    },
    {
      id: 'mem-riya',
      tripId,
      name: 'Riya',
      role: 'member',
      joinedAt: '2026-12-07T00:00:00.000Z',
      leftAt: null,
      isActive: true,
    },
    {
      id: 'mem-karan',
      tripId,
      name: 'Karan',
      role: 'member',
      joinedAt: '2026-12-07T00:00:00.000Z',
      leftAt: null,
      isActive: true,
    },
    {
      id: 'mem-neha',
      tripId,
      name: 'Neha',
      role: 'member',
      joinedAt: '2026-12-10T09:00:00.000Z', // Day 4 mid-trip joiner
      leftAt: null,
      isActive: true,
    },
  ];

  const stops: Stop[] = [
    {
      id: 'stop-delhi',
      tripId,
      orderIndex: 0,
      name: 'Delhi',
      stopType: 'origin',
      arrivalAt: null,
      departureAt: '2026-12-07T06:05:00.000Z',
      durationText: 'Departure',
      notes: 'Board Ajmer Shatabdi Express from New Delhi Railway Station (Platform 1).',
      lat: 28.6139,
      lng: 77.209,
    },
    {
      id: 'stop-jaipur',
      tripId,
      orderIndex: 1,
      name: 'Jaipur',
      stopType: 'intermediate',
      arrivalAt: '2026-12-07T10:40:00.000Z',
      departureAt: '2026-12-09T09:00:00.000Z',
      durationText: '2 nights',
      notes: 'Check into Heritage Haveli near MI Road. Cover Amber Fort, Hawa Mahal & Johari Bazaar.',
      lat: 26.9124,
      lng: 75.7873,
    },
    {
      id: 'stop-ajmer',
      tripId,
      orderIndex: 2,
      name: 'Ajmer',
      stopType: 'intermediate',
      arrivalAt: '2026-12-09T11:30:00.000Z',
      departureAt: '2026-12-09T16:30:00.000Z',
      durationText: '5 hrs',
      notes: 'Added mid-trip on Day 3 for Ana Sagar Lake, Dargah Sharif & Kadhi Kachori lunch.',
      lat: 26.4499,
      lng: 74.6399,
    },
    {
      id: 'stop-pushkar',
      tripId,
      orderIndex: 3,
      name: 'Pushkar',
      stopType: 'intermediate',
      arrivalAt: '2026-12-09T17:15:00.000Z',
      departureAt: '2026-12-11T07:30:00.000Z',
      durationText: '2 nights',
      notes: 'Neha joins on Day 4 morning! Rent scooters for sunset at Savitri Mata Temple.',
      lat: 26.4897,
      lng: 74.5511,
    },
    {
      id: 'stop-udaipur',
      tripId,
      orderIndex: 4,
      name: 'Udaipur',
      stopType: 'destination',
      arrivalAt: '2026-12-11T13:30:00.000Z',
      departureAt: '2026-12-12T20:00:00.000Z',
      durationText: '2 days',
      notes: 'Lake Pichola sunset boat ride, City Palace, and Ambrai Ghat farewell dinner.',
      lat: 24.5854,
      lng: 73.7125,
    },
  ];

  const legs: RouteLeg[] = [
    {
      id: 'leg-delhi-jaipur',
      tripId,
      fromStopId: 'stop-delhi',
      toStopId: 'stop-jaipur',
      travelMode: 'train',
    },
    {
      id: 'leg-jaipur-ajmer',
      tripId,
      fromStopId: 'stop-jaipur',
      toStopId: 'stop-ajmer',
      travelMode: 'car',
    },
    {
      id: 'leg-ajmer-pushkar',
      tripId,
      fromStopId: 'stop-ajmer',
      toStopId: 'stop-pushkar',
      travelMode: 'car',
    },
    {
      id: 'leg-pushkar-udaipur',
      tripId,
      fromStopId: 'stop-pushkar',
      toStopId: 'stop-udaipur',
      travelMode: 'bus',
    },
  ];

  const hotelSplits = allocateEqualSplit(900000, ['mem-aman', 'mem-riya', 'mem-karan']);
  const dinnerSplits = allocateEqualSplit(240000, ['mem-aman', 'mem-riya', 'mem-karan']);
  const scooterSplits = allocateEqualSplit(120000, ['mem-aman', 'mem-riya', 'mem-karan', 'mem-neha']);
  const boatSplits = allocateEqualSplit(100000, ['mem-aman', 'mem-riya', 'mem-karan']);

  const expenses: Expense[] = [
    {
      id: 'exp-boat',
      tripId,
      title: 'Udaipur Boat Ride & Snacks',
      amountMinor: 100000, // ₹1,000 -> ₹333.34 / ₹333.33 / ₹333.33
      category: 'activities',
      expenseDate: '2026-12-11T23:59:59.999Z', // Day 5
      paidByMemberId: 'mem-aman',
      splitType: 'equal',
      isFixedUpfront: false,
      createdByMemberId: 'mem-aman',
      updatedAt: '2026-12-11T17:30:00.000Z',
      splits: boatSplits.map((s) => ({
        id: `sp-boat-${s.memberId}`,
        expenseId: 'exp-boat',
        memberId: s.memberId,
        shareMinor: s.shareMinor,
        isAdminOverride: false,
      })),
    },
    {
      id: 'exp-scooter',
      tripId,
      title: 'Pushkar Scooter Rental',
      amountMinor: 120000, // ₹1,200 across all 4 (₹300 each)
      category: 'transport',
      expenseDate: '2026-12-10T23:59:59.999Z', // Day 4
      paidByMemberId: 'mem-karan',
      splitType: 'equal',
      isFixedUpfront: false,
      createdByMemberId: 'mem-karan',
      updatedAt: '2026-12-10T11:20:00.000Z',
      splits: scooterSplits.map((s) => ({
        id: `sp-scooter-${s.memberId}`,
        expenseId: 'exp-scooter',
        memberId: s.memberId,
        shareMinor: s.shareMinor,
        isAdminOverride: false,
      })),
    },
    {
      id: 'exp-dinner',
      tripId,
      title: 'Jaipur Group Dinner',
      amountMinor: 240000, // ₹2,400 across 3 (₹800 each)
      category: 'food',
      expenseDate: '2026-12-08T23:59:59.999Z', // Day 2
      paidByMemberId: 'mem-riya',
      splitType: 'equal',
      isFixedUpfront: false,
      createdByMemberId: 'mem-riya',
      updatedAt: '2026-12-08T21:15:00.000Z',
      splits: dinnerSplits.map((s) => ({
        id: `sp-dinner-${s.memberId}`,
        expenseId: 'exp-dinner',
        memberId: s.memberId,
        shareMinor: s.shareMinor,
        isAdminOverride: false,
      })),
    },
    {
      id: 'exp-hotel',
      tripId,
      title: 'Jaipur Hotel Booking',
      amountMinor: 900000, // ₹9,000 fixed upfront across 3 (₹3,000 each)
      category: 'stay',
      expenseDate: '2026-12-07T23:59:59.999Z', // Day 1
      paidByMemberId: 'mem-aman',
      splitType: 'equal',
      isFixedUpfront: true,
      createdByMemberId: 'mem-aman',
      updatedAt: '2026-12-07T08:00:00.000Z',
      splits: hotelSplits.map((s) => ({
        id: `sp-hotel-${s.memberId}`,
        expenseId: 'exp-hotel',
        memberId: s.memberId,
        shareMinor: s.shareMinor,
        isAdminOverride: false,
      })),
    },
  ];

  return {
    trip,
    members,
    stops,
    legs,
    expenses,
  };
}
