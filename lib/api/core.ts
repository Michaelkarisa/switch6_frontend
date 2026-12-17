import { resetAllCaches } from '../cache-registry';

export const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:8000/v1';

// ─────────────────────────────────────────────────────────────────────────────
// Auth token
// ─────────────────────────────────────────────────────────────────────────────
export let AUTH_TOKEN: string | null = null;

// `Secure` cookies are silently dropped on plain http (e.g. http://10.x.x.x:3000), so decide
// by the page's protocol, not by NODE_ENV. A null value deletes the cookie.
function writeCookie(name: string, value: string | null) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${value ?? ''}; path=/; SameSite=Lax${value ? '' : '; Max-Age=0'}${secure}`;
}

export function setAuthToken(token: string | null) {
  // A different token means a different user (login, logout, impersonation): drop every cached screen.
  const previous = AUTH_TOKEN ?? (typeof window !== 'undefined' ? localStorage.getItem('dimbacast-token') : null);
  AUTH_TOKEN = token;
  if (previous !== token) resetAllCaches();
  if (typeof window !== 'undefined') {
    writeCookie('dimbacast-token', token);
    if (token) localStorage.setItem('dimbacast-token', token);
    else        localStorage.removeItem('dimbacast-token');
  }
}

export function setRoleCookie(role: string) {
  if (typeof window !== 'undefined') {
    writeCookie('dimbacast-role', role);
    // ✅ Save for all roles (or remove the condition entirely)
    localStorage.setItem('dimbacast-role', role);
  }
}

export function getAuthToken(): string | null {
  if (AUTH_TOKEN) return AUTH_TOKEN;
  if (typeof window !== 'undefined') return localStorage.getItem('dimbacast-token');
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Role constants
// ─────────────────────────────────────────────────────────────────────────────
export const ROLES = {
  /** @deprecated legacy catch-all role; new accounts are admin_finance / admin_content */
  ADMIN:         'admin',
  SUPERADMIN:    'superadmin',
  ADMIN_FINANCE: 'admin_finance',   // subscriptions, ads, payments, revenue
  ADMIN_CONTENT: 'admin_content',   // matches, clubs, leagues, players, referees
  BROADCASTER: 'broadcaster',
  ADVERTISER:  'advertiser',
} as const;

export type Role = typeof ROLES[keyof typeof ROLES];

// ─────────────────────────────────────────────────────────────────────────────
// Backend response envelope
// { success, message, data, meta? }
// ─────────────────────────────────────────────────────────────────────────────
export interface Envelope<T = unknown> {
  success: boolean;
  message: string;
  data:    T;
  meta?:   Record<string, unknown>;
  errors?: unknown;
}

// Paginated response shape from Api::paginated()
export interface Paginated<T> {
  data: T[];
  meta: {
    current_page: number;
    per_page:     number;
    total:        number;
    last_page:    number;
    from:         number | null;
    to:           number | null;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Domain types — matched exactly to backend model fields
// ─────────────────────────────────────────────────────────────────────────────

/** AuthService::userPayload() */
export interface UserData {
  id:      string;
  name:    string;
  email:   string;
  phone?:  string;
  quality: string;
  role:    string;          // legacy single-role string
  roles:   string[];        // Spatie getRoleNames()
  status:  string;
  camera?: number;
  api_token?: string;       // kept for legacy compat — token is in meta.token
  game_type?: string;
  admin_scopes?: ('finance' | 'content' | 'super')[];
  /** Broadcasters: does the current plan allow self-sponsorship ads (Pro)? */
  ads_enabled?: boolean | null;
  /** Advertisers: what they declared at sign-up and where vetting stands. */
  advertiser?: {
    business_name: string; category: string; category_label: string;
    requires_license: boolean; license_verified: boolean; can_advertise: boolean;
    is_league_sponsor: boolean; league_sponsor_requested: boolean;
    /** pending (being checked) · approved · rejected · suspended (policy violation) */
    vetting_status?: 'pending' | 'approved' | 'rejected' | 'suspended';
    /** Why this advertiser can't create ads right now, in plain words (null when they can). */
    blocked_reason?: string | null;
  } | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// UserPrefs — persists user + token in localStorage
// ─────────────────────────────────────────────────────────────────────────────
export const UserPrefs = {
  save(user: UserData) {
    if (typeof window === 'undefined') return;
    localStorage.setItem('dimbacast-user', JSON.stringify(user));
  },
  get(): UserData | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem('dimbacast-user');
      return raw ? (JSON.parse(raw) as UserData) : null;
    } catch { return null; }
  },
  clear() {
    if (typeof window === 'undefined') return;
    localStorage.removeItem('dimbacast-user');
    setAuthToken(null);
    writeCookie('dimbacast-role', null);
    localStorage.removeItem('dimbacast-role');
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Role helpers
// ─────────────────────────────────────────────────────────────────────────────
export function getUserRole(): string | null {
  const user = UserPrefs.get();
  if (!user) return null;
  // Prefer Spatie roles[] array; fall back to legacy role string
  if (Array.isArray(user.roles) && user.roles.length > 0) return user.roles[0];
  return user.role ?? null;
}

export function hasRole(...roles: string[]): boolean {
  const user = UserPrefs.get();
  if (!user) return false;
  const userRoles = [
    ...(Array.isArray(user.roles) ? user.roles : []),
    ...(user.role ? [user.role] : []),
  ];
  return roles.some(r => userRoles.includes(r));
}

export const ADMIN_ROLES: string[] = [ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN_CONTENT, ROLES.ADMIN];

export function isAdmin():       boolean { return hasRole(...ADMIN_ROLES); }

export function isSuperAdmin():  boolean { return hasRole(ROLES.SUPERADMIN); }

/** Super admins pass every scope; a finance admin only 'finance', a content admin only 'content'. */
export function hasAdminScope(scope: 'finance' | 'content'): boolean {
  return hasRole(ROLES.SUPERADMIN, ROLES.ADMIN, scope === 'finance' ? ROLES.ADMIN_FINANCE : ROLES.ADMIN_CONTENT);
}

export function isBroadcaster(): boolean { return hasRole(ROLES.BROADCASTER); }

export function isAdvertiser():  boolean { return hasRole(ROLES.ADVERTISER); }

export function roleDashboard(): string {
  const user = UserPrefs.get();
  console.log("userData local: ",user);
  if (isAdmin())      return '/admin';
  if (isAdvertiser()) return '/dashboard';
  return '/dashboard';
}

// ─────────────────────────────────────────────────────────────────────────────
// Idempotency key
//
// Derived from the request itself, like a password hash: the same user sending the same
// method + path + data always produces the same key, so a double click, a retry or a second tab
// reaches the server with an identical key and gets the first response back instead of being
// processed (or paid) twice. Different data gives a different key.
//   key = SHA-256( userId | METHOD | path | canonical(body) )
// ─────────────────────────────────────────────────────────────────────────────
export function canonicalise(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalise);
  if (value && typeof value === 'object') {
    return Object.keys(value as object).sort().reduce<Record<string, unknown>>((acc, k) => {
      acc[k] = canonicalise((value as Record<string, unknown>)[k]);
      return acc;
    }, {});
  }
  return value === undefined ? null : value;
}

/** Stable text for a request body. Files contribute name + size + last-modified, not their bytes. */
export function canonicalBody(body: BodyInit | undefined): string {
  if (body === undefined || body === null) return '';
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const parts: string[] = [];
    body.forEach((v, k) => {
      parts.push(`${k}=${typeof v === 'string' ? v : `file:${v.name}:${v.size}:${v.lastModified}`}`);
    });
    return parts.sort().join('&');
  }
  if (typeof body === 'string') {
    try { return JSON.stringify(canonicalise(JSON.parse(body))); } catch { return body; }
  }
  return String(body);
}

// Small synchronous SHA-256 used when crypto.subtle is unavailable (plain-http dev servers).
export function sha256Fallback(input: string): string {
  const K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
  ];
  const bytes = Array.from(new TextEncoder().encode(input));
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 0xff);
  const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < bytes.length; off += 64) {
    const w = new Array<number>(64);
    for (let i = 0; i < 16; i++) w[i] = (bytes[off+i*4] << 24) | (bytes[off+i*4+1] << 16) | (bytes[off+i*4+2] << 8) | bytes[off+i*4+3];
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i-15],7) ^ rotr(w[i-15],18) ^ (w[i-15] >>> 3);
      const s1 = rotr(w[i-2],17) ^ rotr(w[i-2],19) ^ (w[i-2] >>> 10);
      w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0;
    }
    let [a,b,c,d,e,f,g,h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e,6) ^ rotr(e,11) ^ rotr(e,25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
      const S0 = rotr(a,2) ^ rotr(a,13) ^ rotr(a,22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0]=(H[0]+a)|0; H[1]=(H[1]+b)|0; H[2]=(H[2]+c)|0; H[3]=(H[3]+d)|0;
    H[4]=(H[4]+e)|0; H[5]=(H[5]+f)|0; H[6]=(H[6]+g)|0; H[7]=(H[7]+h)|0;
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return sha256Fallback(input);
}

/** Same data → same key. Exported so any caller (and tests) can derive the key for a request. */
export async function deriveIdempotencyKey(method: string, path: string, body?: BodyInit): Promise<string> {
  const userId = UserPrefs.get()?.id ?? 'guest';
  return sha256Hex(`${userId}|${method.toUpperCase()}|${path}|${canonicalBody(body)}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Core fetch
// Response envelope: { success, message, data, meta? }
// Token lives in meta.token on login/register; data = user object
// ─────────────────────────────────────────────────────────────────────────────
export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
  requireAuth = false,
): Promise<{ data: T; meta: Record<string, unknown> }> {

  const method     = (options.method ?? 'GET').toUpperCase();
  const isWrite    = ['POST', 'PUT', 'PATCH'].includes(method);
  const isFormData = options.body instanceof FormData;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers as Record<string, string> ?? {}),
  };

  if (!isFormData) headers['Content-Type'] = 'application/json';

  if (requireAuth) {
    const token = getAuthToken();

    if (!token) {
      console.error('[API REQUEST ERROR] Missing auth token');
      throw new Error('Authentication required — please log in');
    }

    headers['Authorization'] = `Bearer ${token}`;
  }

  const body: BodyInit | undefined = options.body instanceof FormData
    ? options.body
    : options.body !== undefined
      ? (typeof options.body === 'string'
          ? options.body
          : JSON.stringify(options.body))
      : undefined;

  // Same request data → same key; the server replays the first response for a repeat.
  if (isWrite) headers['Idempotency-Key'] = await deriveIdempotencyKey(method, path, body);

  const url = `${BASE_URL}${path}`;

  // REQUEST LOG
  console.groupCollapsed(`📤 API REQUEST → ${method} ${url}`);
  console.log('Method:', method);
  console.log('URL:', url);
  console.log('Headers:', headers);

  // Never print secrets (passwords, one-time codes) to the console.
  const SECRET = /password|code|token/i;
  if (options.body instanceof FormData) {
    console.log('Body: FormData');
    for (const [key, value] of options.body.entries()) {
      console.log(`${key}:`, SECRET.test(key) ? '[hidden]' : value);
    }
  } else {
    const parsed = body ? JSON.parse(body as string) : null;
    console.log('Body:', parsed && typeof parsed === 'object'
      ? Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k, SECRET.test(k) ? '[hidden]' : v]))
      : parsed);
  }

  console.groupEnd();

  const res = await fetch(url, {
    ...options,
    headers,
    body,
  });

  let envelope: Envelope<T> | null = null;

  try {
    envelope = await res.json();
  } catch {
    envelope = null;
  }

  // RESPONSE LOG
  console.groupCollapsed(`📥 API RESPONSE ← ${method} ${url}`);
  console.log('Status:', res.status);
  console.log('OK:', res.ok);
  console.log('Response:', envelope);
  console.groupEnd();

  if (!res.ok) {
    const msg = envelope?.message ?? `HTTP ${res.status}`;

    console.error('❌ API ERROR:', {
      method,
      url,
      status: res.status,
      message: msg,
      response: envelope,
    });

    // Callers that need more than the message (e.g. "verify your email first") read status/data off the error.
    throw Object.assign(new Error(msg), { status: res.status, data: envelope?.data ?? null });
  }

  return {
    data: envelope?.data as T,
    meta: (envelope?.meta ?? {}) as Record<string, unknown>,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Money helper: the API may return amounts as numbers or numeric strings.
// ─────────────────────────────────────────────────────────────────────────────
export const fmtMoney = (n: number | string | null | undefined, cur = 'KES') =>
  `${cur} ${Number(n ?? 0).toLocaleString()}`;


// ─────────────────────────────────────────────────────────────────────────────
// Uploads. Anything that used to ask for a URL (logos, photos) takes an image file instead.
// A write with files goes out as multipart/form-data; laravel reads PUT bodies only as POST, so an update
// with files is sent as POST + `_method=PUT`.
// ─────────────────────────────────────────────────────────────────────────────
/** A picked file, 'remove' to clear the saved image, or nothing. */
export type FileField = File | 'remove' | null | undefined;
export type FileFields = Record<string, FileField>;

export const hasFiles = (files?: FileFields): boolean =>
  !!files && Object.values(files).some(f => f instanceof File || f === 'remove');

export function toFormData(payload: Record<string, unknown>, files: FileFields = {}): FormData {
  const form = new FormData();
  Object.entries(payload).forEach(([k, v]) => {
    if (v === undefined) return;
    if (v === null) { form.append(k, ''); return; }
    if (typeof v === 'boolean') { form.append(k, v ? '1' : '0'); return; }
    if (Array.isArray(v)) { v.forEach(item => form.append(`${k}[]`, String(item))); return; }
    form.append(k, String(v));
  });
  Object.entries(files).forEach(([k, f]) => {
    if (f instanceof File) form.append(k, f);
    else if (f === 'remove') form.append(`remove_${k}`, '1');
  });
  return form;
}

/**
 * POST/PUT with optional image files. Plain JSON when there are none (unchanged behaviour); multipart
 * when there are. `method` is the logical method: an update with files is POSTed with `_method=PUT`.
 */
export async function apiWrite<T>(path: string, method: 'POST' | 'PUT', payload: Record<string, unknown>, files?: FileFields) {
  if (!hasFiles(files)) {
    return apiFetch<T>(path, { method, body: JSON.stringify(payload) }, true);
  }
  const form = toFormData(method === 'PUT' ? { ...payload, _method: 'PUT' } : payload, files);
  return apiFetch<T>(path, { method: 'POST', body: form }, true);
}
