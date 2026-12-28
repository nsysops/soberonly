export interface GuardrailItem {
  kind?: string;
  type?: string;
  title?: string;
  place?: string;
  venue?: string;
  note?: string;
  notes?: string;
  description?: string;
  social?: string;
  source?: string;
  [key: string]: unknown;
}

export interface GuardrailResult {
  allowed: boolean;
  reason: string;
}

export function evaluateClientGuardrail(item: GuardrailItem | null | undefined): GuardrailResult;
export function isStrictlySoberEvent(item: GuardrailItem | null | undefined): boolean;
