export interface SavedSearchState {
  location: string;
  check_in: string;
  check_out: string;
  guests: number;
}

export interface SavedCheckoutDraft {
  name: string;
  phone: string;
  email: string;
  couponCode: string;
  holdId?: string;
  holdExpiresAt?: string;
}

const SEARCH_KEY = 'romeo_web_search_state';
const CHECKOUT_KEY = 'romeo_web_checkout_draft';
const CUSTOMER_TOKEN_KEY = 'romeo_web_customer_token';

export function saveSearchState(state: SavedSearchState): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(SEARCH_KEY, JSON.stringify(state));
}

export function loadSearchState(): SavedSearchState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SEARCH_KEY);
    return raw ? (JSON.parse(raw) as SavedSearchState) : null;
  } catch {
    return null;
  }
}

export function saveCheckoutDraft(draft: SavedCheckoutDraft): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(CHECKOUT_KEY, JSON.stringify(draft));
}

export function loadCheckoutDraft(): SavedCheckoutDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(CHECKOUT_KEY);
    return raw ? (JSON.parse(raw) as SavedCheckoutDraft) : null;
  } catch {
    return null;
  }
}

export function clearCheckoutHoldFromDraft(): void {
  const existing = loadCheckoutDraft();
  if (!existing) return;
  saveCheckoutDraft({ ...existing, holdId: undefined, holdExpiresAt: undefined });
}

export function saveCustomerToken(token: string): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(CUSTOMER_TOKEN_KEY, token);
}

export function loadCustomerToken(): string | null {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem(CUSTOMER_TOKEN_KEY);
}

export function clearCustomerToken(): void {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
}
