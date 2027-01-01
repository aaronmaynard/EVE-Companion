export function estimateIndustryJobProgress(
  startDate: string,
  endDate: string,
  now: Date,
): number | null {
  const start = Date.parse(startDate);
  const end = Date.parse(endDate);
  const current = now.getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(current) || end <= start) {
    return null;
  }
  return Math.round(Math.max(0, Math.min(1, (current - start) / (end - start))) * 100);
}
