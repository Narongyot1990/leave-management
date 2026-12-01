import type { CellLocation } from '@/lib/shift-planner';

export type Translate = (en: string, th: string) => string;

export function formatPlannerDate(date: string, locale: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(date));
}

export class PlannerRequestError extends Error {
  details: (CellLocation & { reason: string })[];
  constructor(message: string, details: (CellLocation & { reason: string })[]) {
    super(message);
    this.details = details;
  }
}

export async function plannerRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...options });
  const payload = await response.json();
  if (!response.ok) throw new PlannerRequestError(payload.error ?? 'Request failed', Array.isArray(payload.details) ? payload.details : []);
  return payload as T;
}
