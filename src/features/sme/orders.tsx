import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useSMEOrders } from '@/features/sme/queries';
import type { SMEOrder } from '@/features/sme/api';
import { ErrorState, LoadingState } from '@/components/States';
import CartScreen from '@/app/(tabs)/cart';
import SavedProductsScreen from '@/app/saved';
import { Badge, OrderCard, OrderDetailsSheet, cap, fmtDate, statusTone } from '@/features/sme/order-ui';
import { formatNaira } from '@/utils/money';
import { colors, radius, shadows, spacing, typography } from '@/theme';

// Web parity: views/sme/OrdersEnhanced.tsx — "Orders Management" hub with
// 4 tabs (Orders / Cart / Track / Wishlist). The Orders tab gets the
// search + status filter, Active/Past sub-tabs, and the orders table
// (rendered as order cards on mobile); Cart/Wishlist reuse the existing
// cart and saved screens; Track lists orders and opens the order route
// which carries the full tracking detail panel.

const ACTIVE_STATUSES = new Set(['pending', 'confirmed', 'processing', 'shipped', 'in_transit', 'packed']);
const PAST_STATUSES = new Set(['delivered', 'cancelled', 'refunded']);

const TOP_TABS = [
  { key: 'orders', label: 'Orders', icon: 'cube-outline' as const },
  { key: 'cart', label: 'Cart', icon: 'cart-outline' as const },
  { key: 'track', label: 'Track', icon: 'car-outline' as const },
  { key: 'wishlist', label: 'Wishlist', icon: 'heart-outline' as const },
] as const;

// Web parity: the status Select options.
const STATUS_OPTIONS = [
  { key: 'all', label: 'All Statuses' },
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'processing', label: 'Processing' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'cancelled', label: 'Cancelled' },
];

// Web parity: TrackOrdersContent status buckets + tabs.
const mapTrackStatus = (status: string) => {
  switch ((status || '').toLowerCase()) {
    case 'processing':
      return 'processing';
    case 'packed':
      return 'packed';
    case 'shipped':
      return 'shipped';
    case 'in_transit':
      return 'in_transit';
    case 'delivered':
    case 'completed':
      return 'delivered';
    case 'cancelled':
    case 'canceled':
    case 'refunded':
    case 'returned':
      return 'issue';
    default:
      return 'pending';
  }
};

const TRACK_TABS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'processing', label: 'Processing' },
  { key: 'shipped', label: 'On the Way' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'issue', label: 'Issues' },
];

const trackStatusLabel = (track: string, raw: string) =>
  raw === 'cancelled' || raw === 'canceled' ? 'Cancelled'
  : raw === 'refunded' ? 'Refunded'
  : track === 'shipped' ? 'Dispatched'
  : track === 'in_transit' ? 'In Transit'
  : cap(track);

/* ------------------------------------------------------------------ */
/* Orders pane                                                         */
/* ------------------------------------------------------------------ */

function OrdersPane({
  orders,
  loading,
  error,
  onRetry,
}: {
  orders: SMEOrder[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [subTab, setSubTab] = useState<'active' | 'past'>('active');
  const [selected, setSelected] = useState<{ order: SMEOrder; type: 'active' | 'past' } | null>(null);

  const { active, past } = useMemo(() => ({
    active: orders.filter((o) => ACTIVE_STATUSES.has(o.status.toLowerCase())),
    past: orders.filter((o) => PAST_STATUSES.has(o.status.toLowerCase())),
  }), [orders]);

  const applyFilters = (list: SMEOrder[]) =>
    list.filter((o) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        q === '' ||
        o.order_number.toLowerCase().includes(q) ||
        (o.product_name ?? '').toLowerCase().includes(q);
      return matchesSearch && (statusFilter === 'all' || o.status === statusFilter);
    });

  const filteredActive = applyFilters(active);
  const filteredPast = applyFilters(past);
  const shown = subTab === 'active' ? filteredActive : filteredPast;
  const filterLabel = STATUS_OPTIONS.find((o) => o.key === statusFilter)?.label ?? 'All Statuses';
  const filtered = search !== '' || statusFilter !== 'all';

  return (
    <View style={{ flex: 1 }}>
      {/* Filters card — search + status select */}
      <View style={styles.filterCard}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={15} color={colors.textFaint} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search orders..."
            placeholderTextColor={colors.textFaint}
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
          />
          {search !== '' && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={colors.textFaint} />
            </Pressable>
          )}
        </View>
        <Pressable style={styles.selectBtn} onPress={() => setPickerOpen(true)}>
          <Ionicons name="funnel-outline" size={14} color={colors.textMuted} />
          <Text style={styles.selectBtnText} numberOfLines={1}>{filterLabel}</Text>
          <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
        </Pressable>
      </View>

      {/* Active/Past sub-tabs with counts */}
      <View style={styles.subTabRow}>
        {(['active', 'past'] as const).map((t) => {
          const count = t === 'active' ? filteredActive.length : filteredPast.length;
          const on = subTab === t;
          return (
            <Pressable key={t} onPress={() => setSubTab(t)} style={[styles.subTab, on && styles.subTabActive]}>
              <Text style={[styles.subTabText, on && styles.subTabTextActive]}>
                {t === 'active' ? 'Active' : 'Past'} ({count})
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <LoadingState label="Loading orders…" />
      ) : error ? (
        <ErrorState onRetry={onRetry} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ paddingBottom: spacing['2xl'] }}
          renderItem={({ item }) => (
            <OrderCard
              order={item}
              type={subTab}
              showAmount
              onViewDetails={() => setSelected({ order: item, type: subTab })}
              onTrack={subTab === 'active' ? () => router.push(`/order/${item.id}` as any) : undefined}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Ionicons name="cube-outline" size={40} color={colors.textFaint} />
              <Text style={styles.emptyTitle}>No {subTab} orders</Text>
              <Text style={styles.emptyHint}>
                {filtered
                  ? 'Try adjusting your filters'
                  : subTab === 'active'
                    ? 'Start by browsing products in the marketplace'
                    : 'Your completed and cancelled orders will appear here'}
              </Text>
              {!filtered && subTab === 'active' && (
                <Pressable style={styles.emptyBtn} onPress={() => router.push('/(tabs)' as any)}>
                  <Ionicons name="add" size={15} color={colors.textOnPrimary} />
                  <Text style={styles.emptyBtnText}>Browse Products</Text>
                </Pressable>
              )}
            </View>
          }
        />
      )}

      {/* Status filter picker — bottom sheet, web Select parity */}
      <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setPickerOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Filter by status</Text>
            {STATUS_OPTIONS.map((o) => (
              <Pressable
                key={o.key}
                style={styles.pickerRow}
                onPress={() => { setStatusFilter(o.key); setPickerOpen(false); }}
              >
                <Text style={[styles.pickerText, statusFilter === o.key && styles.pickerTextActive]}>
                  {o.label}
                </Text>
                {statusFilter === o.key && <Ionicons name="checkmark" size={16} color={colors.primary} />}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <OrderDetailsSheet
        order={selected?.order ?? null}
        type={selected?.type ?? 'active'}
        onClose={() => setSelected(null)}
        onTrack={(o) => router.push(`/order/${o.id}` as any)}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Track pane — web parity: TrackOrdersContent list side               */
/* ------------------------------------------------------------------ */

function TrackPane({ orders, loading }: { orders: SMEOrder[]; loading: boolean }) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all');

  const tracked = useMemo(
    () =>
      orders.map((o) => ({
        ...o,
        trackStatus: mapTrackStatus(o.status),
      })),
    [orders],
  );

  const filtered = useMemo(
    () =>
      tracked.filter((o) => {
        const q = search.trim().toLowerCase();
        const matchesSearch =
          q === '' ||
          o.order_number.toLowerCase().includes(q) ||
          (o.product_name ?? '').toLowerCase().includes(q) ||
          o.items.some((i) => (i.product_name ?? '').toLowerCase().includes(q));
        const matchesTab =
          tab === 'all' ||
          (tab === 'shipped'
            ? o.trackStatus === 'shipped' || o.trackStatus === 'in_transit'
            : o.trackStatus === tab);
        return matchesSearch && matchesTab;
      }),
    [tracked, search, tab],
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.trackHeader}>
        <Text style={styles.trackTitle}>Track Your Orders</Text>
        <Text style={styles.trackSub}>
          Stay updated on the progress of your purchases and deliveries
        </Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trackTabs}>
        {TRACK_TABS.map((t) => {
          const on = tab === t.key;
          return (
            <Pressable key={t.key} onPress={() => setTab(t.key)} style={[styles.trackTab, on && styles.trackTabActive]}>
              <Text style={[styles.trackTabText, on && styles.trackTabTextActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={15} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search orders by ID or product"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
        />
      </View>

      {loading ? (
        <LoadingState label="Loading orders…" />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ paddingBottom: spacing['2xl'] }}
          renderItem={({ item }) => (
            <Pressable style={styles.trackCard} onPress={() => router.push(`/order/${item.id}` as any)}>
              <View style={styles.trackCardTop}>
                <Text style={styles.trackCardId} numberOfLines={1}>{item.order_number}</Text>
                <Badge
                  text={trackStatusLabel(item.trackStatus, item.status)}
                  tone={statusTone(item.trackStatus === 'issue' ? 'cancelled' : item.status)}
                />
              </View>
              <Text style={styles.trackCardMeta}>
                {fmtDate(item.created_at)} · {formatNaira(item.total_amount)}
              </Text>
              <Text style={styles.trackCardItems} numberOfLines={2}>{item.product_name}</Text>
              <Text style={styles.trackCardVendor}>{item.vendor_name || 'Unknown Vendor'}</Text>
            </Pressable>
          )}
          ListEmptyComponent={
            <Text style={styles.trackEmpty}>No orders found</Text>
          }
        />
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

export function SmeOrdersScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const ordersQuery = useSMEOrders(user?.id);
  const [tab, setTab] = useState<(typeof TOP_TABS)[number]['key']>('orders');

  const orders = ordersQuery.data ?? [];

  const exportOrders = async () => {
    const headers = ['Order Number', 'Product', 'Order Date', 'Status', 'Total Amount'];
    const csv = [
      headers.join(','),
      ...orders.map((o) =>
        [o.order_number, o.product_name || 'N/A', fmtDate(o.created_at), o.status, o.total_amount].join(','),
      ),
    ].join('\n');
    try {
      await Share.share({ message: csv, title: `orders_${fmtDate(new Date().toISOString())}.csv` });
    } catch {
      /* dismissed */
    }
  };

  return (
    <View style={styles.screen}>
      {/* Header — "Orders Management" + Export/Browse (web parity) */}
      <View style={styles.header}>
        <Text style={styles.title}>Orders Management</Text>
        <Text style={styles.subtitle}>Track and manage all your orders, cart, and favorites</Text>
        <View style={styles.headerBtns}>
          <Pressable style={styles.outlineBtn} onPress={exportOrders}>
            <Ionicons name="download-outline" size={14} color={colors.text} />
            <Text style={styles.outlineBtnText}>Export</Text>
          </Pressable>
          <Pressable style={styles.primaryBtn} onPress={() => router.push('/(tabs)' as any)}>
            <Ionicons name="add" size={15} color={colors.textOnPrimary} />
            <Text style={styles.primaryBtnText}>Browse</Text>
          </Pressable>
        </View>
      </View>

      {/* Top tabs — web parity: Orders / Cart / Track / Wishlist */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topTabs}>
        {TOP_TABS.map((t) => {
          const on = tab === t.key;
          return (
            <Pressable key={t.key} onPress={() => setTab(t.key)} style={[styles.topTab, on && styles.topTabActive]}>
              <Ionicons name={t.icon} size={13} color={on ? colors.textOnPrimary : colors.textMuted} />
              <Text style={[styles.topTabText, on && styles.topTabTextActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Panes — keep mounted so tab switches preserve state */}
      <View style={{ flex: 1 }}>
        <View style={tab === 'orders' ? styles.paneVisible : styles.paneHidden}>
          <OrdersPane
            orders={orders}
            loading={ordersQuery.isLoading}
            error={!!ordersQuery.isError}
            onRetry={() => ordersQuery.refetch()}
          />
        </View>
        <View style={tab === 'cart' ? styles.paneVisible : styles.paneHidden}>
          <CartScreen />
        </View>
        <View style={tab === 'track' ? styles.paneVisible : styles.paneHidden}>
          <TrackPane orders={orders} loading={ordersQuery.isLoading} />
        </View>
        <View style={tab === 'wishlist' ? styles.paneVisible : styles.paneHidden}>
          <SavedProductsScreen />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  header: { marginBottom: spacing.md },
  title: { ...typography.h1, fontSize: 22, color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  headerBtns: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, justifyContent: 'flex-end' },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  outlineBtnText: { ...typography.captionStrong, color: colors.text },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  primaryBtnText: { ...typography.captionStrong, color: colors.textOnPrimary },
  topTabs: { gap: spacing.sm, paddingBottom: spacing.md },
  topTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 9,
    backgroundColor: colors.surface,
  },
  topTabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  topTabText: { ...typography.captionStrong, color: colors.textMuted },
  topTabTextActive: { color: colors.textOnPrimary },
  paneVisible: { flex: 1 },
  paneHidden: { display: 'none' },
  filterCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.sm,
    gap: spacing.sm,
    marginBottom: spacing.sm,
    ...shadows.card,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 40,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, ...typography.body, fontSize: 13, color: colors.text },
  selectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 40,
    backgroundColor: colors.surface,
  },
  selectBtnText: { ...typography.body, fontSize: 13, color: colors.text, flex: 1 },
  subTabRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 3,
    gap: 2,
    marginBottom: spacing.md,
  },
  subTab: { flex: 1, paddingVertical: 8, borderRadius: radius.sm, alignItems: 'center' },
  subTabActive: { backgroundColor: colors.background, ...shadows.card },
  subTabText: { ...typography.caption, color: colors.textMuted },
  subTabTextActive: { ...typography.captionStrong, color: colors.text },
  emptyWrap: { alignItems: 'center', paddingVertical: spacing['3xl'] },
  emptyTitle: { ...typography.bodyStrong, fontSize: 16, color: colors.text, marginTop: spacing.sm },
  emptyHint: { ...typography.caption, color: colors.textMuted, marginTop: 4, textAlign: 'center' },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 9,
    marginTop: spacing.md,
  },
  emptyBtnText: { ...typography.captionStrong, color: colors.textOnPrimary },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: spacing.lg,
    paddingBottom: spacing['2xl'],
  },
  sheetHandle: {
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  sheetTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pickerText: { ...typography.body, color: colors.text },
  pickerTextActive: { ...typography.bodyStrong, color: colors.primary },
  trackHeader: { marginBottom: spacing.sm },
  trackTitle: { ...typography.h3, color: colors.text },
  trackSub: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  trackTabs: { gap: spacing.sm, paddingVertical: spacing.sm },
  trackTab: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  trackTabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  trackTabText: { ...typography.captionStrong, color: colors.textMuted },
  trackTabTextActive: { color: colors.textOnPrimary },
  trackCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.sm,
    ...shadows.card,
  },
  trackCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  trackCardId: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  trackCardMeta: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  trackCardItems: { ...typography.body, fontSize: 14, color: colors.text, marginTop: 6 },
  trackCardVendor: { ...typography.micro, color: colors.textFaint, marginTop: 4 },
  trackEmpty: { ...typography.body, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing['3xl'] },
});
