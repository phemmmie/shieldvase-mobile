import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { copyText } from '@/utils/clipboard';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorReferral } from '@/features/vendor/queries';
import { StatCard, StatusBadge, formatDate } from '@/features/sme/components';
import { LoadingState } from '@/components/States';
import { useToast } from '@/components/Toast';
import { formatNaira } from '@/utils/money';
import { env } from '@/config/env';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/ReferEarn.tsx — six tabs: Overview / My
// referral links / Buyer referrals / Vendor referrals / Reward wallet /
// Reward history, all fed by the same tables (referral_codes, clicks,
// orders, referral_rewards, reward_wallets, vendor_profiles).

type Tab = 'overview' | 'links' | 'buyers' | 'vendors' | 'wallet' | 'history';
const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'links', label: 'My referral links' },
  { key: 'buyers', label: 'Buyer referrals' },
  { key: 'vendors', label: 'Vendor referrals' },
  { key: 'wallet', label: 'Reward wallet' },
  { key: 'history', label: 'Reward history' },
];

export default function VendorReferEarnScreen() {
  const { user } = useAuth();
  const { show } = useToast();
  const query = useVendorReferral(user?.id);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const data = query.data;

  const referralLink = data?.code?.code ? `${env.siteUrl}/v/${data.code.code}` : null;
  const walletBalance = useMemo(
    () => (data?.wallets || []).reduce((s: number, w: any) => s + (Number(w.balance) || 0), 0),
    [data?.wallets],
  );
  const rewardsTotal = useMemo(
    () => (data?.rewards || []).reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0),
    [data?.rewards],
  );

  if (query.isLoading) return <LoadingState label="Loading referrals…" />;

  const copy = async () => {
    if (!referralLink) return;
    await copyText(referralLink);
    setCopied(true);
    show('success', 'Referral link copied');
    setTimeout(() => setCopied(false), 1500);
  };

  const share = () => {
    if (!referralLink) return;
    Share.share({
      message: `Shop quality construction materials on ShieldVase via my link: ${referralLink}`,
    });
  };

  const linkCard = (
    <View style={styles.linkCard}>
      <Text style={styles.linkLabel}>Your referral page</Text>
      <Text style={styles.linkValue} numberOfLines={1}>
        {referralLink ?? 'No referral code assigned yet'}
      </Text>
      <View style={styles.linkActions}>
        <Pressable style={styles.linkBtn} onPress={copy} disabled={!referralLink}>
          <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={14} color={colors.primary} />
          <Text style={styles.linkBtnText}>{copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
        <Pressable style={styles.linkBtn} onPress={share} disabled={!referralLink}>
          <Ionicons name="share-social-outline" size={14} color={colors.primary} />
          <Text style={styles.linkBtnText}>Share</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Refer & Earn' }} />
      <Text style={styles.title}>Refer & Earn</Text>
      <Text style={styles.subtitle}>Referral links, wallet & rewards</Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabRow}
      >
        {TABS.map((t) => (
          <Pressable
            key={t.key}
            onPress={() => setTab(t.key)}
            style={[styles.tabChip, tab === t.key && styles.tabChipActive]}
          >
            <Text style={[styles.tabChipText, tab === t.key && styles.tabChipTextActive]}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === 'overview' && (
        <View style={styles.statGrid}>
          <StatCard label="Visits" value={String(data?.clicks.length ?? 0)} icon="eye-outline" />
          <StatCard
            label="Referred orders"
            value={String(data?.orders.length ?? 0)}
            icon="cart-outline"
          />
          <StatCard label="Rewards earned" value={formatNaira(rewardsTotal)} icon="gift-outline" />
          <StatCard label="Wallet balance" value={formatNaira(walletBalance)} icon="wallet-outline" />
        </View>
      )}

      {tab === 'links' && linkCard}

      {tab === 'buyers' && (
        <View>
          {(data?.orders ?? []).length === 0 ? (
            <Text style={styles.empty}>No referred orders yet.</Text>
          ) : (
            (data?.orders ?? []).map((o: any) => (
              <View key={o.id} style={styles.rewardRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rewardTitle} numberOfLines={1}>Order {o.id.slice(0, 8)}</Text>
                  <Text style={styles.rewardMeta}>{formatDate(o.created_at)}</Text>
                </View>
                {o.status ? <StatusBadge status={o.status} /> : null}
                <Text style={styles.rewardAmount}>{formatNaira(o.total_amount || 0)}</Text>
              </View>
            ))
          )}
        </View>
      )}

      {tab === 'vendors' && (
        <View>
          {(data?.vendors ?? []).length === 0 ? (
            <Text style={styles.empty}>No referred vendors yet.</Text>
          ) : (
            (data?.vendors ?? []).map((v: any) => (
              <View key={v.user_id} style={styles.rewardRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rewardTitle} numberOfLines={1}>
                    {v.vendor_id || 'Vendor'}
                  </Text>
                  <Text style={styles.rewardMeta}>{formatDate(v.created_at)}</Text>
                </View>
                {v.verification_status ? <StatusBadge status={v.verification_status} /> : null}
              </View>
            ))
          )}
        </View>
      )}

      {tab === 'wallet' && (
        <View>
          {(data?.wallets ?? []).length === 0 ? (
            <Text style={styles.empty}>No reward wallets yet.</Text>
          ) : (
            (data?.wallets ?? []).map((w: any, i: number) => (
              <View key={w.id ?? i} style={styles.rewardRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rewardTitle} numberOfLines={1}>
                    {(w.reward_kind || w.kind || 'Wallet').replace(/_/g, ' ')}
                  </Text>
                </View>
                <Text style={styles.rewardAmount}>{formatNaira(w.balance || 0)}</Text>
              </View>
            ))
          )}
        </View>
      )}

      {tab === 'history' && (
        <View>
          {(data?.rewards ?? []).length === 0 ? (
            <Text style={styles.empty}>No rewards yet — share your link to start earning.</Text>
          ) : (
            (data?.rewards ?? []).map((r: any) => (
              <View key={r.id} style={styles.rewardRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rewardTitle} numberOfLines={1}>
                    {r.reward_type || r.programme_type || 'Reward'}
                  </Text>
                  <Text style={styles.rewardMeta}>{formatDate(r.created_at)}</Text>
                </View>
                {r.status ? <StatusBadge status={r.status} /> : null}
                <Text style={styles.rewardAmount}>{formatNaira(r.amount || 0)}</Text>
              </View>
            ))
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  tabRow: { gap: spacing.sm, paddingVertical: spacing.md },
  tabChip: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tabChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabChipText: { ...typography.caption, color: colors.textMuted },
  tabChipTextActive: { color: colors.textOnPrimary, fontWeight: '600' },
  linkCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  linkLabel: { ...typography.caption, color: colors.textMuted },
  linkValue: { ...typography.bodyStrong, color: colors.text, marginTop: 4 },
  linkActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  linkBtnText: { ...typography.caption, color: colors.primary },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  empty: { ...typography.body, color: colors.textMuted },
  rewardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  rewardTitle: { ...typography.bodyStrong, color: colors.text, textTransform: 'capitalize' },
  rewardMeta: { ...typography.caption, color: colors.textFaint, marginTop: 2 },
  rewardAmount: { ...typography.bodyStrong, color: colors.success },
});
