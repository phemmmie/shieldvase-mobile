// Port of web src/utils/distribution.ts — dispatch-window helpers used by
// /order-success and marketplace cards.

export interface DispatchWindow {
  minDays: number;
  maxDays: number;
  label: string;
}

export interface DeliverySource {
  leadTimeDays?: unknown;
  lead_time_days?: unknown;
  availableLocations?: unknown;
  available_locations?: unknown;
}

const normalizeLeadTime = (source: DeliverySource): number | null => {
  const raw = source?.leadTimeDays ?? source?.lead_time_days;
  if (raw === null || raw === undefined || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
};

export const formatDispatchRange = (
  minDays?: number | null,
  maxDays?: number | null,
): string | null => {
  const min = Number.isFinite(Number(minDays)) ? Math.round(Number(minDays)) : null;
  const max = Number.isFinite(Number(maxDays)) ? Math.round(Number(maxDays)) : null;
  if (min === null && max === null) return null;

  const normalizedMin = min ?? max ?? 0;
  const normalizedMax = max ?? min ?? normalizedMin;
  const plural = (value: number) => `${value} day${value === 1 ? '' : 's'}`;

  if (normalizedMax === 0) return 'Same-day';
  if (normalizedMin === 0) return `Same-day to ${plural(normalizedMax)}`;
  return normalizedMin === normalizedMax
    ? `Up to ${plural(normalizedMax)}`
    : `${plural(normalizedMin)}–${plural(normalizedMax)}`;
};

export const getDispatchWindow = (sources: DeliverySource[] | null | undefined): DispatchWindow | null => {
  const days = (sources || [])
    .map(normalizeLeadTime)
    .filter((day): day is number => day !== null);

  if (days.length === 0) return null;

  const minDays = Math.min(...days);
  const maxDays = Math.max(...days);

  return {
    minDays,
    maxDays,
    label: formatDispatchRange(minDays, maxDays) || `${maxDays} days`,
  };
};
