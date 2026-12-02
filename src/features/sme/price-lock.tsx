import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useAuth } from '@/features/auth/AuthContext';
import { useActivePriceLocks, useMyPriceLocks } from '@/features/deals/queries';
import { getDepositInfo, type PriceLock, type PriceLockParticipant } from '@/features/deals/api';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, shadows, spacing, typography } from '@/theme';

// Web parity: views/sme/PriceLock.tsx — "Price Lock Management" with the
// PaymentReminderBanner + tabs Active Deals / My Locks / Completed /
// Expired. Cards mirror PriceLockActive/History/Completed/Expired.

const TABS = [
  { key: 'active', label: 'Active Deals' },
  { key: 'history', label: 'My Locks' },
  { key: 'completed', label: 'Completed' },
  { key: 'expired', label: 'Expired' },
] as const;

const fmtDate = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${m[d.getMonth()]} ${pad(d.getDate())}, ${d.getFullYear()}`;
};

const useNow = () => useState(() => Date.now())[0];

const PAYMENT_TONE: Record<string, { bg: string; fg: string; label: string }> = {
  pending: { bg: '#FFEDD5', fg: '#9A3412', label: 'Payment pending' },
  deposit_paid: { bg: '#FEF3C7', fg: '#92400E', label: 'Deposit paid' },
  fully_paid: { bg: '#DCFCE7', fg: '#166534', label: 'Fully paid' },
};

const lockImage = (pl: PriceLock | null | undefined) => pl?.product?.images?.[0] ?? null;

const joinPath = (pl: PriceLock) => `/deals/join/price-lock/${pl.id}`;
const viewPath = (pl: PriceLock) =>
  pl.slug ? `/deals/price-lock/${pl.slug}` : `/deals/join/price-lock/${pl.id}`;

// Web parity: balance due for a participant — explicit balance_due, else
// total minus deposit, else derive from the plan percentage.
const balanceDue = (p: PriceLockParticipant) => {
  if (p.balance_due != null) return p.balance_due;
  if (p.total_amount != null && p.deposit_amount != null) return p.total_amount - p.deposit_amount;
  return null;
};
const depositPct = (p: PriceLockParticipant) =>
  p.deposit_percentage != null ? Math.round(p.deposit_percentage * 100) : getDepositInfo(p.price_lock?.payment_plan).label;

async function shareDeal(pl: PriceLock) {
  try {
    await Share.share({ message: `Check out this Price Lock deal on ShieldVase: ${pl.title}` });
  } catch {
    /* dismissed */
  }
}

function ProgressBar({ current, target }: { current: number; target: number }) {
  const pct = target > 0 ? Math.min((current / target) * 100, 100) : 0;
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${pct}%` }]} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* PaymentReminderBanner — web parity                                  */
/* ------------------------------------------------------------------ */

function ReminderBanner({ locks }: { locks: PriceLockParticipant[] }) {
  const router = useRouter();
  const now = useNow();
  const pending = locks.filter((p) =>
    p.payment_status === 'deposit_paid' &&
    p.status === 'active' &&
    p.price_lock?.status === 'active' &&
    new Date(p.price_lock?.end_date ?? 0).getTime() > now,
  );
  if (pending.length === 0) return null;

  return (
    <View style={styles.bannerStack}>
      {pending.map((p) => (
        <View key={p.id} style={styles.banner}>
          <Ionicons name="alert-circle-outline" size={17} color="#D97706" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.bannerText}>
              <Text style={styles.bannerStrong}>{depositPct(p)} Deposit Paid</Text>
              {' — '}{p.price_lock?.title}: Balance of {formatNaira(balanceDue(p) ?? 0)} due
            </Text>
          </View>
          <Pressable
            style={styles.bannerBtn}
            onPress={() => p.price_lock && router.push(joinPath(p.price_lock) as any)}
          >
            <Ionicons name="card-outline" size={13} color={colors.textOnPrimary} />
            <Text style={styles.bannerBtnText}>Pay Balance</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Active Deals — web PriceLockActive                                  */
/* ------------------------------------------------------------------ */

function ActiveCard({ pl }: { pl: PriceLock }) {
  const router = useRouter();
  const image = lockImage(pl);
  const locked = pl.current_locked_quantity ?? 0;
  const total = pl.total_available_quantity ?? 0;
  // Web parity: count only payment-verified lockers.
  const verified = pl.participants.filter(
    (p) => p.payment_status === 'deposit_paid' || p.payment_status === 'fully_paid',
  );
  const verifiedQty = verified.reduce((s, p) => s + (p.locked_quantity ?? 0), 0);
  const discount = pl.original_price && pl.locked_price
    ? Math.round(((pl.original_price - pl.locked_price) / pl.original_price) * 100)
    : null;
  const deposit = getDepositInfo(pl.payment_plan);

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        {image && <Image source={{ uri: image }} style={styles.thumb} contentFit="cover" />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            <Text style={styles.cardTitle} numberOfLines={2}>{pl.title}</Text>
            <Pressable onPress={() => shareDeal(pl)} hitSlop={8}>
              <Ionicons name="share-social-outline" size={16} color={colors.textMuted} />
            </Pressable>
          </View>
          {!!pl.product?.name && (
            <Text style={styles.productName} numberOfLines={1}>{pl.product.name}</Text>
          )}
        </View>
      </View>

      <View style={styles.priceRow}>
        <View>
          {!!pl.original_price && (
            <Text style={styles.priceStrike}>{formatNaira(pl.original_price)}</Text>
          )}
          <Text style={styles.priceMain}>{formatNaira(pl.locked_price)}</Text>
        </View>
        {discount !== null && discount > 0 && (
          <View style={styles.offBadge}>
            <Text style={styles.offBadgeText}>{discount}% OFF</Text>
          </View>
        )}
      </View>

      <View>
        <View style={styles.progressMeta}>
          <Text style={styles.metaMuted}>Locked / Available</Text>
          <Text style={styles.metaStrong}>{locked} / {total} units</Text>
        </View>
        <ProgressBar current={locked} target={total} />
      </View>

      <View style={styles.metaStack}>
        <View style={styles.metaItem}>
          <Ionicons name="calendar-outline" size={12} color={colors.textMuted} />
          <Text style={styles.metaText}>Ends: {fmtDate(pl.end_date)}</Text>
        </View>
        <View style={styles.metaItem}>
          <Ionicons name="time-outline" size={12} color={colors.textMuted} />
          <Text style={styles.metaText}>Lock duration: {pl.lock_duration_days} days</Text>
        </View>
        <View style={styles.metaItem}>
          <Ionicons name="card-outline" size={12} color={colors.textMuted} />
          <Text style={styles.metaText}>
            {deposit.label === '100%' ? 'Full payment upfront' : `${deposit.label} deposit, ${deposit.balanceLabel} on delivery`}
          </Text>
        </View>
        {!!pl.max_quantity_per_sme && (
          <View style={styles.metaItem}>
            <Ionicons name="cube-outline" size={12} color={colors.textMuted} />
            <Text style={styles.metaText}>Max {pl.max_quantity_per_sme} units per buyer</Text>
          </View>
        )}
        {verifiedQty > 0 && (
          <View style={styles.metaItem}>
            <Ionicons name="people-outline" size={12} color={colors.textMuted} />
            <Text style={styles.metaText}>
              {verifiedQty} unit{verifiedQty !== 1 ? 's' : ''} already locked by{' '}
              {verified.length} buyer{verified.length !== 1 ? 's' : ''}
            </Text>
          </View>
        )}
      </View>

      <Pressable style={styles.actionBtn} onPress={() => router.push(viewPath(pl) as any)}>
        <Text style={styles.actionBtnText}>Lock Price</Text>
      </Pressable>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* My Locks / Completed / Expired — web PriceLockHistory et al.        */
/* ------------------------------------------------------------------ */

function LockCard({ p }: { p: PriceLockParticipant }) {
  const router = useRouter();
  const pl = p.price_lock;
  const now = useNow();
  if (!pl) return null;
  const image = lockImage(pl);
  const tone = PAYMENT_TONE[p.payment_status] ?? PAYMENT_TONE.pending;
  const canPayBalance =
    p.payment_status === 'deposit_paid' &&
    pl.status === 'active' &&
    new Date(pl.end_date ?? 0).getTime() > now;
  const expires = p.expires_at ? new Date(p.expires_at) : null;
  const daysLeft = expires ? Math.ceil((expires.getTime() - now) / 86400000) : null;

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        {image && <Image source={{ uri: image }} style={styles.thumb} contentFit="cover" />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cardTitle} numberOfLines={2}>{pl.title}</Text>
          <View style={styles.badgeRowInline}>
            <View style={[styles.payBadge, { backgroundColor: tone.bg }]}>
              <Text style={[styles.payBadgeText, { color: tone.fg }]}>{tone.label}</Text>
            </View>
            <Pressable onPress={() => shareDeal(pl)} hitSlop={8}>
              <Ionicons name="share-social-outline" size={14} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.metaStack}>
        <View style={styles.qtyBadge}>
          <Text style={styles.qtyBadgeText}>Your Lock: {p.locked_quantity} units</Text>
        </View>
        <View style={styles.metaItem}>
          <Ionicons name="calendar-outline" size={11} color={colors.textMuted} />
          <Text style={styles.metaText}>Locked: {fmtDate(p.locked_at)}</Text>
        </View>
        {!!p.expires_at && (
          <View style={styles.metaItem}>
            <Ionicons name="time-outline" size={11} color={colors.textMuted} />
            <Text style={styles.metaText}>
              Expires: {fmtDate(p.expires_at)}
              {daysLeft !== null && daysLeft >= 0 ? ` (${daysLeft} day${daysLeft !== 1 ? 's' : ''} left)` : ''}
            </Text>
          </View>
        )}
        {balanceDue(p) != null && balanceDue(p)! > 0 && (
          <View style={styles.metaItem}>
            <Ionicons name="card-outline" size={11} color={colors.textMuted} />
            <Text style={styles.metaText}>Balance due: {formatNaira(balanceDue(p)!)}</Text>
          </View>
        )}
      </View>

      <View style={styles.cardFooter}>
        <View>
          <Text style={styles.metaMuted}>Locked Price</Text>
          <Text style={styles.priceMain}>{formatNaira(pl.locked_price)}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {canPayBalance && (
            <Pressable style={styles.payBtn} onPress={() => router.push(joinPath(pl) as any)}>
              <Text style={styles.payBtnText}>Pay Balance</Text>
            </Pressable>
          )}
          <Pressable style={styles.viewBtn} onPress={() => router.push(viewPath(pl) as any)}>
            <Text style={styles.viewBtnText}>View Details</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

export function SmePriceLockScreen() {
  const { user } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('active');
  const activeQ = useActivePriceLocks();
  const mineQ = useMyPriceLocks(user?.id);

  const mine = useMemo(() => mineQ.data ?? [], [mineQ.data]);
  const now = useNow();

  // Web parity: PriceLockHistory — active, used, pending participation states.
  const historyRows = useMemo(
    () => mine.filter((p) => ['active', 'used', 'pending'].includes(p.status)),
    [mine],
  );
  const completedRows = useMemo(
    () => mine.filter((p) => p.payment_status === 'fully_paid'),
    [mine],
  );
  const expiredRows = useMemo(
    () =>
      mine.filter(
        (p) =>
          p.price_lock &&
          (p.price_lock.status === 'expired' || new Date(p.price_lock.end_date ?? 0).getTime() < now),
      ),
    [mine, now],
  );

  // Web parity: PriceLockHistory stats strip.
  const stats = useMemo(() => {
    if (!historyRows.length) return null;
    return {
      locks: historyRows.length,
      qty: historyRows.reduce((s, p) => s + (p.locked_quantity || 0), 0),
      value: historyRows.reduce(
        (s, p) => s + (p.total_amount || p.locked_quantity * (p.price_lock?.locked_price || 0)),
        0,
      ),
      savings: historyRows.reduce(
        (s, p) =>
          s + (((p.price_lock?.original_price || 0) - (p.price_lock?.locked_price || 0)) * p.locked_quantity),
        0,
      ),
    };
  }, [historyRows]);

  const isMineTab = tab !== 'active';
  const query = isMineTab ? mineQ : activeQ;
  const rows = tab === 'history' ? historyRows : tab === 'completed' ? completedRows : expiredRows;

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Price Lock Management</Text>
      <Text style={styles.subtitle}>Browse, join, and manage your price lock deals</Text>

      <ReminderBanner locks={mine} />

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

      {tab === 'history' && stats && (
        <View style={styles.statsRow}>
          {[
            { label: 'Locks', value: String(stats.locks) },
            { label: 'Units', value: String(stats.qty) },
            { label: 'Value', value: formatNaira(stats.value) },
            { label: 'Savings', value: formatNaira(stats.savings) },
          ].map((s) => (
            <View key={s.label} style={styles.statCard}>
              <Text style={styles.statValue} numberOfLines={1}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>
      )}

      {query.isLoading ? (
        <LoadingState label="Loading price locks…" />
      ) : query.isError ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : tab === 'active' ? (
        (activeQ.data ?? []).length === 0 ? (
          <EmptyState title="No active price lock deals available" />
        ) : (
          <ScrollView contentContainerStyle={{ paddingBottom: spacing['2xl'] }} showsVerticalScrollIndicator={false}>
            {(activeQ.data ?? []).map((pl) => <ActiveCard key={pl.id} pl={pl} />)}
          </ScrollView>
        )
      ) : rows.length === 0 ? (
        <EmptyState
          title={
            tab === 'history' ? "You haven't locked any prices yet"
            : tab === 'completed' ? 'No completed price locks'
            : 'No expired price locks'
          }
        />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: spacing['2xl'] }} showsVerticalScrollIndicator={false}>
          {rows.map((p) => <LockCard key={p.id} p={p} />)}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  title: { ...typography.h1, fontSize: 22, color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  bannerStack: { gap: spacing.sm, marginTop: spacing.md },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  bannerText: { ...typography.caption, color: '#92400E' },
  bannerStrong: { fontWeight: '700' },
  bannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
  },
  bannerBtnText: { ...typography.captionStrong, color: colors.textOnPrimary },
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
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    alignItems: 'center',
    ...shadows.card,
  },
  statValue: { ...typography.bodyStrong, fontSize: 14, color: colors.text },
  statLabel: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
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
  badgeRowInline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 4 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  priceStrike: { ...typography.caption, color: colors.textMuted, textDecorationLine: 'line-through' },
  priceMain: { ...typography.h3, fontSize: 18, color: colors.primary },
  offBadge: { backgroundColor: colors.secondary, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  offBadgeText: { ...typography.micro, color: colors.textOnPrimary, fontWeight: '700' },
  progressMeta: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.background, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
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
  payBadge: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 },
  payBadgeText: { ...typography.micro, fontWeight: '600' },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  actionBtn: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 10,
  },
  actionBtnText: { ...typography.bodyStrong, fontSize: 14, color: colors.textOnPrimary },
  payBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  payBtnText: { ...typography.captionStrong, color: colors.textOnPrimary },
  viewBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  viewBtnText: { ...typography.captionStrong, color: colors.text },
});
