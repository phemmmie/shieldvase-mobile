import { supabase } from '@/api/supabase';

// Web parity: src/lib/activityEventDisplay.ts — display helpers for the
// dotted activity-log event vocabulary shared with the WhatsApp bot.

export const EVENT_PHRASES: Record<string, string> = {
  'auth.signup': 'Signed up',
  'auth.login': 'Logged in',
  'auth.logout': 'Logged out',
  'auth.login_failed': 'Login failed',
  'auth.otp_sent': 'Code sent',
  'auth.otp_failed': 'Code entered incorrectly',
  'auth.session_expired': 'Session expired',
  'auth.password_reset_requested': 'Password reset requested',
  'auth.password_changed': 'Password changed',
  'auth.phone_already_registered': 'Phone already registered',
  'auth.email_already_registered': 'Email already registered',
  'auth.email_phone_mismatch': 'Email/phone mismatch',
  'auth.number_change_confirmed': 'Number change confirmed',
  'auth.link_refused': 'Link refused',
  'auth.platform_fault': 'Platform fault',
};

/** The five conflict-shaped events — expected daily traffic, not incidents. */
export const IDENTITY_CONFLICT_EVENTS = [
  'auth.phone_already_registered',
  'auth.email_already_registered',
  'auth.email_phone_mismatch',
  'auth.number_change_confirmed',
  'auth.link_refused',
];

export const PLATFORM_FAULT_EVENT = 'auth.platform_fault';

export function eventPhrase(event: string): string {
  return EVENT_PHRASES[event] ?? event;
}

/** metadata fields worth surfacing per event; everything else is noise. */
const DETAIL_FIELDS: Record<string, string[]> = {
  'auth.phone_already_registered': ['account_email_masked'],
  'auth.email_already_registered': ['email_masked', 'account_phone_masked', 'on_whatsapp'],
  'auth.email_phone_mismatch': ['tried_email_masked', 'own_email_masked'],
  'auth.platform_fault': ['code', 'stage'],
  'auth.login': ['method', 'account_type'],
  'auth.signup': ['method', 'account_type'],
  'auth.otp_failed': ['attempt', 'locked'],
  'auth.session_expired': ['reason'],
};

const FIELD_LABELS: Record<string, string> = {
  account_email_masked: 'account',
  email_masked: 'email',
  account_phone_masked: 'account phone',
  on_whatsapp: 'on WhatsApp',
  tried_email_masked: 'tried',
  own_email_masked: 'own',
  code: 'code',
  stage: 'stage',
  method: 'method',
  account_type: 'type',
  attempt: 'attempt',
  locked: 'locked',
  reason: 'reason',
};

/** Renders the relevant metadata fields for an event as "label: value" pairs. */
export function eventDetail(
  event: string,
  metadata: Record<string, unknown> | null | undefined,
): string {
  if (!metadata) return '—';
  const fields = DETAIL_FIELDS[event];
  if (!fields) return '—';
  const parts = fields
    .filter((f) => metadata[f] !== undefined && metadata[f] !== null && metadata[f] !== '')
    .map((f) => `${FIELD_LABELS[f] ?? f}: ${String(metadata[f])}`);
  return parts.length ? parts.join(' · ') : '—';
}

// Web parity: src/utils/phoneFormat.ts — +2348012345678 normalisation, or
// null if not a recognizable NG number.
export function normalizeNigerianPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  if (digits.startsWith('234') && digits.length === 13) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `+234${digits.slice(1)}`;
  if (digits.length === 10) return `+234${digits}`;
  return null;
}

// Web parity: src/lib/activityLogger.ts — in-app admin events inserted via
// the log_admin_activity RPC; failures are swallowed. Session id is a
// per-app-launch random string (no sessionStorage on RN).
const sessionId = `sess_${Math.random().toString(36).slice(2)}`;

export interface LogActivityArgs {
  action: string;
  category?: 'security' | 'transactions' | 'system' | 'administration' | 'user_management';
  activityType?: 'success' | 'error' | 'warning' | 'info';
  severity?: 'low' | 'medium' | 'high' | 'critical';
  userType?: 'admin' | 'vendor' | 'sme' | 'system' | 'business_developer';
  resourceType?: string;
  resourceId?: string | null;
  details?: Record<string, unknown>;
}

export async function logActivity(args: LogActivityArgs): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.rpc('log_admin_activity', {
      p_user_id: user.id,
      p_action: args.action,
      p_resource_type: args.resourceType ?? null,
      p_resource_id: args.resourceId ?? null,
      p_details: args.details ?? {},
      p_activity_type: args.activityType ?? 'info',
      p_user_type: args.userType ?? 'admin',
      p_category: args.category ?? 'administration',
      p_severity_level: args.severity ?? 'low',
      p_ip_address: null,
      p_user_agent: 'shieldvase-mobile',
      p_session_id: sessionId,
    });
  } catch (e) {
    console.warn('logActivity failed', e);
  }
}
