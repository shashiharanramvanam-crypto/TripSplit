import type { RouteLeg, Stop, StopType, TravelMode } from '../../types/trip.ts';

export function resolveStopType(index: number, total: number): StopType {
  if (total <= 1 || index === 0) return 'origin';
  if (index === total - 1) return 'destination';
  return 'intermediate';
}

export function normalizeStops(stops: Stop[]): Stop[] {
  const sorted = [...stops].sort((a, b) => a.orderIndex - b.orderIndex);
  return sorted.map((stop, idx) => ({
    ...stop,
    orderIndex: idx,
    stopType: resolveStopType(idx, sorted.length),
  }));
}

export function buildLegsFromStops(
  tripId: string,
  orderedStops: Stop[],
  existingLegs: RouteLeg[],
  defaultMode: TravelMode = 'car'
): RouteLeg[] {
  const existingMap = new Map<string, RouteLeg>();
  for (const leg of existingLegs) {
    existingMap.set(`${leg.fromStopId}->${leg.toStopId}`, leg);
  }

  const nextLegs: RouteLeg[] = [];
  for (let i = 0; i < orderedStops.length - 1; i++) {
    const fromStop = orderedStops[i];
    const toStop = orderedStops[i + 1];
    const existing = existingMap.get(`${fromStop.id}->${toStop.id}`);
    nextLegs.push({
      id: existing?.id ?? `leg_${fromStop.id}_${toStop.id}`,
      tripId,
      fromStopId: fromStop.id,
      toStopId: toStop.id,
      travelMode: existing?.travelMode ?? defaultMode,
    });
  }

  return nextLegs;
}

export function insertStopBetween(
  tripId: string,
  stops: Stop[],
  legs: RouteLeg[],
  insertAfterIndex: number,
  newStopInput: Omit<Stop, 'orderIndex' | 'stopType'>,
  modeBefore: TravelMode = 'car',
  modeAfter: TravelMode = 'car'
): { stops: Stop[]; legs: RouteLeg[] } {
  const normalized = normalizeStops(stops);
  const clampedInsertIndex = Math.max(0, Math.min(insertAfterIndex + 1, normalized.length));

  const newStop: Stop = {
    ...newStopInput,
    tripId,
    orderIndex: clampedInsertIndex,
    stopType: 'intermediate',
  };

  const combined = [
    ...normalized.slice(0, clampedInsertIndex),
    newStop,
    ...normalized.slice(clampedInsertIndex),
  ].map((s, idx, arr) => ({
    ...s,
    orderIndex: idx,
    stopType: resolveStopType(idx, arr.length),
  }));

  const prevStop = clampedInsertIndex > 0 ? combined[clampedInsertIndex - 1] : null;
  const nextStop = clampedInsertIndex < combined.length - 1 ? combined[clampedInsertIndex + 1] : null;

  const seededLegs: RouteLeg[] = [...legs];
  if (prevStop) {
    seededLegs.push({
      id: `leg_${prevStop.id}_${newStop.id}`,
      tripId,
      fromStopId: prevStop.id,
      toStopId: newStop.id,
      travelMode: modeBefore,
    });
  }
  if (nextStop) {
    seededLegs.push({
      id: `leg_${newStop.id}_${nextStop.id}`,
      tripId,
      fromStopId: newStop.id,
      toStopId: nextStop.id,
      travelMode: modeAfter,
    });
  }

  const rebuiltLegs = buildLegsFromStops(tripId, combined, seededLegs);
  return { stops: combined, legs: rebuiltLegs };
}

export function reorderStopsPure(
  tripId: string,
  stops: Stop[],
  legs: RouteLeg[],
  orderedStopIds: string[]
): { stops: Stop[]; legs: RouteLeg[] } {
  const stopMap = new Map<string, Stop>();
  for (const s of stops) {
    stopMap.set(s.id, s);
  }

  if (orderedStopIds.length !== stops.length) {
    throw new Error('orderedStopIds length must match stops length');
  }

  const reordered: Stop[] = orderedStopIds.map((id, idx) => {
    const found = stopMap.get(id);
    if (!found) {
      throw new Error(`Unknown stopId in reorder: ${id}`);
    }
    return {
      ...found,
      orderIndex: idx,
      stopType: resolveStopType(idx, orderedStopIds.length),
    };
  });

  const rebuiltLegs = buildLegsFromStops(tripId, reordered, legs);
  return { stops: reordered, legs: rebuiltLegs };
}

export function deleteStopPure(
  tripId: string,
  stops: Stop[],
  legs: RouteLeg[],
  stopId: string
): { stops: Stop[]; legs: RouteLeg[] } {
  const normalized = normalizeStops(stops);
  const idx = normalized.findIndex((s) => s.id === stopId);
  if (idx === -1) {
    throw new Error(`Stop not found: ${stopId}`);
  }
  if (normalized.length <= 2) {
    throw new Error('A trip route must have at least an origin and a destination');
  }

  const prevStop = idx > 0 ? normalized[idx - 1] : null;
  const nextStop = idx < normalized.length - 1 ? normalized[idx + 1] : null;
  const prevLeg = prevStop
    ? legs.find((l) => l.fromStopId === prevStop.id && l.toStopId === stopId)
    : null;

  const remaining = normalized
    .filter((s) => s.id !== stopId)
    .map((s, i, arr) => ({
      ...s,
      orderIndex: i,
      stopType: resolveStopType(i, arr.length),
    }));

  const augmentedLegs = [...legs];
  if (prevStop && nextStop) {
    augmentedLegs.push({
      id: `leg_${prevStop.id}_${nextStop.id}`,
      tripId,
      fromStopId: prevStop.id,
      toStopId: nextStop.id,
      travelMode: prevLeg?.travelMode ?? 'car',
    });
  }

  return {
    stops: remaining,
    legs: buildLegsFromStops(tripId, remaining, augmentedLegs),
  };
}
