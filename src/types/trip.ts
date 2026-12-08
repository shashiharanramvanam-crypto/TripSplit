export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';
export type TripStatus = 'active' | 'closed';
export type TripVisibility = 'private' | 'guest';
export type MemberRole = 'admin' | 'member';
export type StopType = 'origin' | 'intermediate' | 'destination';
export type TravelMode = 'car' | 'bus' | 'train' | 'flight' | 'bike' | 'walk';
export type ExpenseCategory = 'stay' | 'food' | 'transport' | 'activities' | 'shopping' | 'other';
export type SplitType = 'equal' | 'exact';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  provider: 'supabase' | 'local';
}

export interface Trip {
  id: string;
  joinCode: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  baseCurrency: CurrencyCode;
  status: TripStatus;
  routeVersion: number;
  isDemo: boolean;
  visibility: TripVisibility;
  ownerUserId?: string | null;
  inviteToken?: string | null;
  inviteEnabled?: boolean;
  createdAt: string;
}

export interface Member {
  id: string;
  tripId: string;
  name: string;
  role: MemberRole;
  joinedAt: string; // ISO UTC timestamp
  leftAt: string | null; // ISO UTC timestamp or null if still active
  isActive: boolean;
  userId?: string | null;
  isGuest?: boolean;
}

export interface MyTripSummary {
  id: string;
  joinCode: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: CurrencyCode;
  status: TripStatus;
  visibility: TripVisibility;
  role: MemberRole;
  memberCount: number;
  stopCount: number;
  inviteEnabled: boolean;
  createdAt: string;
}

export interface TripInvitePreview {
  access: 'invite_preview';
  inviteToken: string;
  trip: {
    id: string;
    joinCode: string;
    name: string;
    origin: string;
    destination: string;
    startDate: string;
    endDate: string;
    baseCurrency: CurrencyCode;
    status: TripStatus;
    visibility: TripVisibility;
    memberCount: number;
  };
}

export interface Stop {
  id: string;
  tripId: string;
  orderIndex: number; // 0..N-1 contiguous
  name: string;
  stopType: StopType;
  arrivalAt: string | null;
  departureAt: string | null;
  durationText: string;
  notes: string;
  lat: number | null;
  lng: number | null;
}

export interface RouteLeg {
  id: string;
  tripId: string;
  fromStopId: string;
  toStopId: string;
  travelMode: TravelMode;
}

export interface ExpenseSplit {
  id: string;
  expenseId: string;
  memberId: string;
  shareMinor: number; // Integer paise/cents >= 0
  isAdminOverride: boolean;
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  amountMinor: number; // Integer paise/cents > 0
  category: ExpenseCategory;
  expenseDate: string; // ISO UTC timestamp
  paidByMemberId: string;
  splitType: SplitType;
  isFixedUpfront: boolean;
  createdByMemberId: string | null;
  updatedAt: string;
  splits: ExpenseSplit[];
}

export interface TripBundle {
  trip: Trip;
  members: Member[];
  stops: Stop[];
  legs: RouteLeg[];
  expenses: Expense[];
}

export interface MemberBalance {
  memberId: string;
  name: string;
  role: MemberRole;
  isActive: boolean;
  paidMinor: number;
  consumedMinor: number;
  netBalanceMinor: number;
}

export interface SettlementTransfer {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
}

export type AuditStatus =
  | 'INCLUDED'
  | 'ADMIN_OVERRIDE'
  | 'EXCLUDED_LATE_JOINER'
  | 'EXCLUDED_EARLY_EXIT'
  | 'EXCLUDED_PARTIAL_SPLIT';

export interface MemberAuditItem {
  expenseId: string;
  title: string;
  category: ExpenseCategory;
  expenseDate: string;
  totalAmountMinor: number;
  paidByMemberId: string;
  status: AuditStatus;
  paidMinor: number;
  shareMinor: number;
  netEffectMinor: number;
  isFixedUpfront: boolean;
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  label: string;
  totalMinor: number;
  percentage: number;
  count: number;
}

export interface DayWiseTrendItem {
  date: string; // YYYY-MM-DD
  dailyMinor: number;
  cumulativeMinor: number;
  count: number;
}

export interface TripAnalytics {
  totalSpendMinor: number;
  perPersonAverageMinor: number;
  categoryBreakdown: CategoryBreakdownItem[];
  dayWiseTrend: DayWiseTrendItem[];
  memberBalances: MemberBalance[];
  rawTransferCount: number;
  simplifiedTransfers: SettlementTransfer[];
}

export interface StopSuggestion {
  placesToVisit: string[];
  localFood: string[];
  travelTip: string;
  estimatedTravelTime?: string;
  source: 'fallback' | 'gemini';
}

export type ExploreCategory = 'attractions' | 'food' | 'cafes' | 'stays';
export type ExploreSortBy = 'rating' | 'reviews';

export interface ExplorePlace {
  id: string;
  name: string;
  categoryLabel: string | null;
  address: string | null;
  rating: number | null;
  userRatingCount: number | null;
  priceLevel: string | null;
  openNow: boolean | null;
  summary: string | null;
  googleMapsUri: string;
  lat: number | null;
  lng: number | null;
}

export interface ExplorePlacesResponse {
  category: ExploreCategory;
  places: ExplorePlace[];
  source: 'google_places' | 'unavailable';
  widerUsed: boolean;
  quotaExceeded?: boolean;
  error?: string;
}

export const EXPLORE_CATEGORIES: ReadonlyArray<{ value: ExploreCategory; label: string }> = [
  { value: 'attractions', label: 'Attractions' },
  { value: 'food', label: 'Local Food' },
  { value: 'cafes', label: 'Cafes' },
  { value: 'stays', label: 'Stays' },
];

export const EXPENSE_CATEGORIES: ReadonlyArray<{ value: ExpenseCategory; label: string }> = [
  { value: 'stay', label: 'Stay' },
  { value: 'food', label: 'Food' },
  { value: 'transport', label: 'Transport' },
  { value: 'activities', label: 'Activities' },
  { value: 'shopping', label: 'Shopping' },
  { value: 'other', label: 'Other' },
];

export const TRAVEL_MODES: ReadonlyArray<{ value: TravelMode; label: string; color: string }> = [
  { value: 'car', label: 'Car / Cab', color: '#4F46E5' },
  { value: 'bus', label: 'Bus', color: '#0EA5E9' },
  { value: 'train', label: 'Train', color: '#059669' },
  { value: 'flight', label: 'Flight', color: '#7C3AED' },
  { value: 'bike', label: 'Bike / Scooter', color: '#D97706' },
  { value: 'walk', label: 'Walking', color: '#64748B' },
];
