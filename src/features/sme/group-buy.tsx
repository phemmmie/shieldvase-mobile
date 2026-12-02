import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useAuth } from '@/features/auth/AuthContext';
import { useActiveGroupBuys, useMyGroupBuys } from '@/features/deals/queries';
import type { GroupBuy, GroupBuyParticipant } from '@/features/deals/api';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, shadows, spacing, typography } from '@/theme';

// Web parity: views/sme/GroupBuy.tsx — "Group Buy Management" with tabs
// Active / Joined / Expired / Completed. Active shows all live group-buy
// deals; Joined/Expired/Completed come from my group_buy_participants
// rows. Cards mirror GroupBuyActive/Joined/Expired/Completed — image,
// prices, %OFF, quantity progress, participants, location, end date.

const TABS = [
  { key: 'active', label: 'Active' },
  { key: 'joined', label: 'Joined' },
  { key: 'expired', label: 'Expired' },
  { key: 'completed', label: 'Completed' },
] as const;

const fmtDate = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${m[d.getMonth()]} ${pad(d.getDate())}, ${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const useNow = () => useState(() => Date.now())[0];

const dealImage = (deal: GroupBuy | null | undefined) =>
  deal?.product?.images?.[0] ?? null;

function ProgressBar({ current, target }: { current: number; target: number }) {
  const pct = target > 0 ? Math.min((current / target) * 100, 100) : 0;
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${pct}%` }]} />
    </View>
  );
}

async function shareDeal(gb: GroupBuy) {
  try {
    await Share.share({ message: `Check out this Group Buy deal on ShieldVase: ${gb.title}` });
  } catch {
    /* dismissed */
  }
}

/* ------------------------------------------------------------------ */
/* Active tab — web GroupBuyActive                                     */
/* ------------------------------------------------------------------ */

function ActiveCard({ gb, userId }: { gb: GroupBuy; userId: string | undefined }) {
  const router = useRouter();
  const uom = gb.unit_of_measurement || 'units';
  const current = gb.current_quantity ?? 0;
  const target = gb.target_quantity ?? 0;
  const remaining = Math.max(target - current, 0);
  const participants = gb.participants.filter((p) => p.status === 'active' || p.status === 'completed').length;
  const joined = !!userId && gb.participants.some((p) => p.sme_id === userId);
  const image = dealImage(gb);
  const detailPath = gb.slug ? `/deals/group-buy/${gb.slug}` : `/deals/join/group-buy/${gb.id}`;

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        {image && <Image source={{ uri: image }} style={styles.thumb} contentFit="cover" />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            <Text style={styles.cardTitle} numberOfLines={2}>{gb.title}</Text>
            <Pressable onPress={() => shareDeal(gb)} hitSlop={8}>
              <Ionicons name="share-social-outline" size={16} color={colors.textMuted} />
            </Pressable>
          </View>
          {!!gb.product?.name && (
            <Text style={styles.productName} numberOfLines={1}>{gb.product.name}</Text>
          )}
        </View>
      </View>

      <View style={styles.priceRow}>
        <View>
          {!!gb.original_price && (
            <Text style={styles.priceStrike}>{formatNaira(gb.original_price)}</Text>
          )}
          <Text style={styles.priceMain}>{formatNaira(gb.group_buy_price)}</Text>
        </View>
        {!!gb.discount_percentage && (
          <View style={styles.offRow}>
            <Ionicons name="trending-down-outline" size={15} color={colors.secondary} />
            <Text style={styles.offText}>{gb.discount_percentage}% OFF</Text>
          </View>
        )}
      </View>

      <View>
        <View style={styles.progressMeta}>
          <Text style={styles.metaMuted}>{uom}</Text>
          <Text style={styles.metaStrong}>{current} / {target} {uom}</Text>
        </View>
        <ProgressBar current={current} target={target} />
        {remaining > 0 && <Text style={styles.remaining}>{remaining} {uom} remaining</Text>}
      </View>

      <View style={styles.metaGrid}>
        <View style={styles.metaItem}>
          <Ionicons name="calendar-outline" size={12} color={colors.textMuted} />
          <Text style={styles.metaText}>Ends: {fmtDate(gb.end_date)}</Text>
        </View>
        <View style={styles.metaItem}>
          <Ionicons name="people-outline" size={12} color={colors.textMuted} />
          <Text style={styles.metaText}>
            {participants} / {gb.max_participants || gb.min_participants} participants
          </Text>
        </View>
        {!!gb.location && (
          <View style={styles.metaItem}>
            <Ionicons name="location-outline" size={12} color={colors.textMuted} />
            <Text style={styles.metaText}>Location: {gb.location}</Text>
          </View>
        )}
      </View>

      <Pressable
        style={[styles.actionBtn, joined && styles.actionBtnOutline]}
        onPress={() => router.push(detailPath as any)}
      >
        {joined && <Ionicons name="eye-outline" size={15} color={colors.text} />}
        <Text style={[styles.actionBtnText, joined && { color: colors.text }]}>
          {joined ? 'View Deal' : 'Join Deal'}
        </Text>
      </Pressable>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Joined / Expired / Completed — web GroupBuyJoined et al.            */
/* ------------------------------------------------------------------ */

function JoinedCard({ p }: { p: GroupBuyParticipant }) {
  const router = useRouter();
  const gb = p.group_buy;
  if (!gb) return null;
  const uom = gb.unit_of_measurement || 'units';
  const current = gb.current_quantity ?? 0;
  const target = gb.target_quantity ?? 0;
  const remaining = Math.max(target - current, 0);
  const image = dealImage(gb);
  const addr = p.delivery_address
    ? [p.delivery_address.street_address, p.delivery_address.city, p.delivery_address.state]
        .filter(Boolean).join(', ')
    : null;
  const detailPath = gb.slug ? `/deals/group-buy/${gb.slug}` : `/deals/join/group-buy/${gb.id}`;

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        {image && <Image source={{ uri: image }} style={styles.thumb} contentFit="cover" />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cardTitle} numberOfLines={2}>{gb.title}</Text>
          <View style={styles.badgeRowInline}>
            {!!gb.discount_percentage && (
              <View style={styles.offBadge}>
                <Text style={styles.offBadgeText}>{gb.discount_percentage}% OFF</Text>
              </View>
            )}
            <Pressable onPress={() => shareDeal(gb)} hitSlop={8}>
              <Ionicons name="share-social-outline" size={14} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>
      </View>

      <View>
        <View style={styles.progressMeta}>
          <Text style={styles.metaMuted}>{uom}</Text>
          <Text style={styles.metaStrong}>{current} / {target} {uom}</Text>
        </View>
        <ProgressBar current={current} target={target} />
        {remaining > 0 && <Text style={styles.remaining}>{remaining} {uom} remaining</Text>}
      </View>

      <View style={styles.metaStack}>
        <View style={styles.qtyBadge}>
          <Text style={styles.qtyBadgeText}>Your Quantity: {p.quantity} {uom}</Text>
        </View>
        {!!gb.location && (
          <View style={styles.metaItem}>
            <Ionicons name="cube-outline" size={11} color={colors.textMuted} />
            <Text style={styles.metaText}>Location: {gb.location}</Text>
          </View>
        )}
        {!!addr && (
          <View style={styles.metaItem}>
            <Ionicons name="location-outline" size={11} color={colors.textMuted} />
            <Text style={styles.metaText}>Deliver to: {addr}</Text>
          </View>
        )}
        <View style={styles.metaItem}>
          <Ionicons name="calendar-outline" size={11} color={colors.textMuted} />
          <Text style={styles.metaText}>Joined: {fmtDate(p.joined_at)}</Text>
        </View>
      </View>

      <View style={styles.cardFooter}>
        <View>
          <Text style={styles.metaMuted}>Group Price</Text>
          <Text style={styles.priceMain}>{formatNaira(gb.group_buy_price)}</Text>
        </View>
        <Pressable style={styles.viewBtn} onPress={() => router.push(detailPath as any)}>
          <Text style={styles.viewBtnText}>View Details</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

export function SmeGroupBuyScreen() {
  const { user } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('active');
  const activeQ = useActiveGroupBuys();
  const mineQ = useMyGroupBuys(user?.id);

  const mine = useMemo(() => mineQ.data ?? [], [mineQ.data]);
  const now = useNow();

  const joinedRows = useMemo(
    () => mine.filter((p) => p.status === 'active' && p.group_buy && new Date(p.group_buy.end_date ?? 0).getTime() >= now && p.group_buy.status !== 'completed'),
    [mine, now],
  );
  const expiredRows = useMemo(
    () => mine.filter((p) => p.group_buy && new Date(p.group_buy.end_date ?? 0).getTime() < now && p.group_buy.status !== 'completed'),
    [mine, now],
  );
  const completedRows = useMemo(
    () => mine.filter((p) => p.group_buy?.status === 'completed'),
    [mine],
  );

  const isMineTab = tab !== 'active';
  const query = isMineTab ? mineQ : activeQ;
  const rows = tab === 'joined' ? joinedRows : tab === 'expired' ? expiredRows : completedRows;

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Group Buy Management</Text>
      <Text style={styles.subtitle}>Browse and manage your group buying opportunities</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {TABS.map((t) => {
          const on = tab === t.key;
          return (
            <Pressable key={t.key} onPress={() => setTab(t.key)} style={[styles.tab, on && styles.tabActive]}>
              <Text style={[styles.tabText, on && styles.tabTextActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {query.isLoading ? (
        <LoadingState label="Loading group buys…" />
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : tab === 'active' ? (
        (activeQ.data ?? []).length === 0 ? (
          <EmptyState title="No active group buy deals available" />
        ) : (
          <ScrollView contentContainerStyle={{ paddingBottom: spacing['2xl'] }} showsVerticalScrollIndicator={false}>
            {(activeQ.data ?? []).map((gb) => <ActiveCard key={gb.id} gb={gb} userId={user?.id} />)}
          </ScrollView>
        )
      ) : rows.length === 0 ? (
        <EmptyState
          title={
            tab === 'joined' ? "You haven't joined any group buy deals yet"
            : tab === 'expired' ? 'No expired group buy deals'
            : 'No completed group buy deals'
          }
        />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: spacing['2xl'] }} showsVerticalScrollIndicator={false}>
          {rows.map((p) => <JoinedCard key={p.id} p={p} />)}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  title: { ...typography.h1, fontSize: 22, color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  tabs: { gap: spacing.sm, paddingVertical: spacing.md },
  tab: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted },
  tabTextActive: { color: colors.textOnPrimary, fontWeight: '600' },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  cardHead: { flexDirection: 'row', gap: spacing.sm },
  thumb: { width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.border },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 },
  cardTitle: { ...typography.bodyStrong, fontSize: 15, color: colors.text, flex: 1 },
  productName: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  priceStrike: { ...typography.caption, color: colors.textMuted, textDecorationLine: 'line-through' },
  priceMain: { ...typography.h3, fontSize: 18, color: colors.primary },
  offRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  offText: { ...typography.captionStrong, color: colors.secondary },
  offBadge: { backgroundColor: colors.secondary, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  offBadgeText: { ...typography.micro, color: colors.textOnPrimary, fontWeight: '700' },
  badgeRowInline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 4 },
  progressMeta: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.background, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  remaining: { ...typography.micro, color: colors.textMuted, marginTop: 4 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metaStack: { gap: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { ...typography.micro, color: colors.textMuted },
  metaMuted: { ...typography.micro, color: colors.textMuted },
  metaStrong: { ...typography.captionStrong, color: colors.text },
  qtyBadge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  qtyBadgeText: { ...typography.caption, color: colors.text },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 10,
  },
  actionBtnOutline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border },
  actionBtnText: { ...typography.bodyStrong, fontSize: 14, color: colors.textOnPrimary },
  viewBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  viewBtnText: { ...typography.captionStrong, color: colors.text },
});
