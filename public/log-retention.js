export const defaultLogLimit = 5000;
export const unlimitedLogLimit = 'unlimited';
const limits = [1000, 5000, 10000, 25000, 50000, 100000];

export function normalizeLogLimit(value) {
  if (value === unlimitedLogLimit || value === 100 || limits.includes(value)) return value;
  return defaultLogLimit;
}

export function logLimitChoices(current) {
  // Keep a saved legacy 100-entry limit until the user chooses another value.
  const entries = limits.map(value => [value, value.toLocaleString('en-US')]);
  if (current === 100) entries.unshift([100, '100 (previous setting)']);
  return [...entries, [unlimitedLogLimit, 'Unlimited']];
}

export const unlimitedLogWarning = 'Retaining large amounts of diagnostics can increase memory use on lower-end devices.';
