import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';

// Port of web ReferralCard queries — referral_codes / referral_rewards /
// referral_clicks (the live ?ref= program, not the legacy sme_rewards one).

export interface ReferralCode {
  code: string;
  role: string | null;
}

export interface ReferralReward {
  id: string;
  order_amount: number;
  reward_amount: number;
  reward_kind: string;
  source: string | null;
  status: string;
  created_at: string;
}

export function useReferralCode(userId: string | undefined) {
  return useQuery({
    queryKey: ['my-referral-code', userId],
    enabled: !!userId,
    queryFn: async (): Promise<ReferralCode | null> => {
      const { data } = await (supabase.from as any)('referral_codes')
        .select('code, role')
        .eq('user_id', userId!)
        .maybeSingle();
      return data;
    },
  });
}

export function useReferralRewards(userId: string | undefined) {
  return useQuery({
    queryKey: ['my-referral-rewards', userId],
    enabled: !!userId,
    queryFn: async (): Promise<ReferralReward[]> => {
      const { data } = await (supabase.from as any)('referral_rewards')
        .select('id, order_amount, reward_amount, reward_kind, source, status, created_at')
        .eq('referrer_user_id', userId!)
        .order('created_at', { ascending: false })
        .limit(20);
      return data || [];
    },
  });
}

export function useReferralVisits(code: string | undefined) {
  return useQuery({
    queryKey: ['my-referral-visits', code],
    enabled: !!code,
    queryFn: async (): Promise<number> => {
      const { count } = await (supabase.from as any)('referral_clicks')
        .select('id', { count: 'exact', head: true })
        .eq('code', code!);
      return count || 0;
    },
  });
}

// ── SME dashboard rewards (web views/sme/Rewards.tsx parity) ──────────────

export function useSmeRefCode(userId: string | undefined) {
  return useQuery({
    queryKey: ['sme-ref-code', userId],
    enabled: !!userId,
    queryFn: async () =>
      (await (supabase.from as any)('referral_codes').select('*').eq('user_id', userId!).maybeSingle()).data,
  });
}

export function useRewardRules() {
  return useQuery({
    queryKey: ['sme-ref-rules'],
    queryFn: async () =>
      (await (supabase.from as any)('reward_rules')
        .select('programme_type, name, fixed_amount, percent_rate, max_per_order, activation_window_days, beneficiary_role')
        .in('programme_type', ['buyer_referral', 'vendor_referral', 'vendor_activation', 'project_introducer'])).data || [],
  });
}

export function useRewardWallets(userId: string | undefined) {
  return useQuery({
    queryKey: ['sme-wallets', userId],
    enabled: !!userId,
    queryFn: async () =>
      (await (supabase.from as any)('reward_wallets').select('*').eq('user_id', userId!)).data || [],
  });
}

export function useSmeRewardsLedger(userId: string | undefined) {
  return useQuery({
    queryKey: ['sme-rewards', userId],
    enabled: !!userId,
    queryFn: async () =>
      (await (supabase.from as any)('referral_rewards')
        .select('*')
        .or(`referrer_user_id.eq.${userId!},vendor_id.eq.${userId!}`)
        .order('created_at', { ascending: false })).data || [],
  });
}

export function useReferralClicks(code: string | undefined) {
  return useQuery({
    queryKey: ['sme-ref-clicks', code],
    enabled: !!code,
    queryFn: async () =>
      (await (supabase.from as any)('referral_clicks')
        .select('*')
        .eq('code', code!)
        .order('created_at', { ascending: false })
        .limit(30)).data || [],
  });
}

export function useReferredOrders(code: string | undefined) {
  return useQuery({
    queryKey: ['sme-ref-orders', code],
    enabled: !!code,
    queryFn: async () =>
      (await (supabase.from as any)('orders')
        .select('id, sme_id, total_amount, status, payment_status, created_at')
        .eq('referrer_user_id', code!)).data || [],
  });
}

export function useProjectIntroductions(userId: string | undefined) {
  return useQuery({
    queryKey: ['sme-projects', userId],
    enabled: !!userId,
    queryFn: async () =>
      (await (supabase.from as any)('project_introductions')
        .select('*')
        .eq('introducer_user_id', userId!)
        .order('created_at', { ascending: false })).data || [],
  });
}
