import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorReferral } from '@/features/vendor/queries';
import { StatCard, StatusBadge, formatDate } from '@/features/sme/components';
import { LoadingState } from '@/components/States';
import { useToast } from '@/components/Toast';
import { formatNaira } from '@/utils/money';
import { env } from '@/config/env';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/vendor/ReferEarn.tsx — referral link + copy/share,
// overview stats (visits / referred orders / rewards / wallet balance),
// reward history list.
export default function VendorReferEarnScreen() {
  const { user } = useAuth();
  const { show } = useToast();
  const query = useVendorReferral(user?.id);
  const [copied, setCopied] = useState(false);
  const data = query.data;

  const referralLink = data?.code?.code
    ? `${env.siteUrl}/v/${data.code.code}`
    : null;

  const walletBalance = useMemo(
    () =>
      (data?.wallets || []).reduce(
        (sum: number, w: any) => sum + (Number(w.balance) || 0),
        0
      ),
    [data?.wallets]
  );

  if (query.isLoading) return <LoadingState label="Loading referrals…" />;

  const copy = async () => {
    if (!referralLink) return;
    await Clipboard.setStringAsync(referralLink);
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

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Refer & Earn' }} />
      <Text style={styles.title}>Refer & Earn</Text>
      <Text style={styles.subtitle}>Referral links, wallet & rewards</Text>

      <View style={styles.linkCard}>
        <Text style={styles.linkLabel}>Your referral page</Text>
        <Text style={styles.linkValue} numberOfLines={1}>
          {referralLink || 'Referral link pending — contact support'}
        </Text>
        {referralLink ? (
          <View style={styles.linkActions}>
            <Pressable style={styles.linkBtn} onPress={copy}>
              <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={16} color={colors.primary} />
              <Text style={styles.linkBtnText}>{copied ? 'Copied' : 'Copy'}</Text>
            </Pressable>
            <Pressable style={styles.linkBtn} onPress={share}>
              <Ionicons name="share-social-outline" size={16} color={colors.primary} />
              <Text style={styles.linkBtnText}>Share</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <View style={styles.statGrid}>
        <StatCard label="Link visits" value={String(data?.clicks.length ?? 0)} icon="eye-outline" tone={colors.info} />
        <StatCard label="Referred orders" value={String(data?.orders.length ?? 0)} icon="cart-outline" tone={colors.primary} />
        <StatCard label="Rewards earned" value={String(data?.rewards.length ?? 0)} icon="gift-outline" tone={colors.warning} />
        <StatCard label="Wallet balance" value={formatNaira(walletBalance)} icon="wallet-outline" tone={colors.success} />
      </View>

      <Text style={styles.sectionTitle}>Reward history</Text>
      {(data?.rewards || []).length === 0 ? (
        <Text style={styles.empty}>No rewards yet — share your link to start earning.</Text>
      ) : (
        (data?.rewards || []).map((r: any) => (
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  linkCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  linkLabel: { ...typography.caption, color: colors.textMuted },
  linkValue: { ...typography.bodyStrong, color: colors.text, marginTop: 4 },
  linkActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  linkBtnText: { ...typography.caption, color: colors.primary },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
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
