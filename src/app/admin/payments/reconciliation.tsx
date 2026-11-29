import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  useAdminSettlements,
  useGatewayReconSummary,
  useGatewaySync,
  useGatewayTransactions,
  useItemLedger,
  useOrdersMissingAtGateway,
  useRealtimeTable,
  useReconciliationMutations,
  useSettlementOrders,
  useSettlementPreview,
  useVendorLedger,
  useVendorOrders,
  sumCustomCharges,
  type Settlement,
  type VendorLedgerRow,
} from '@/features/admin/queries';
import {
  AdminErrorBox,
  ChipRow,
  exportCsvFile,
  formatDateTime,
  friendlyReconError,
  PaymentStatCard,
  RowLine,
  SearchInput,
  SheetModal,
  StatusPill,
} from '@/features/admin/payments';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { formatNaira } from '@/utils/money';
import { formatDate } from '@/features/sme/components';
import { colors, radius, spacing, typography } from '@/theme';

type PeriodKey = '30d' | '90d' | '12m' | 'all';
type Tab = 'ledger' | 'items' | 'settlements' | 'gateway';

const LOADED_AT = Date.now();

const PERIODS: Record<PeriodKey, { label: string; days: number | null }> = {
  '30d': { label: 'Last 30 days', days: 30 },
  '90d': { label: 'Last 90 days', days: 90 },
  '12m': { label: 'Last 12 months', days: 365 },
  all: { label: 'All time', days: null },
};

const SETTLEMENT_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'Pending', color: colors.warning },
  processing: { label: 'Processing', color: colors.warning },
  paid: { label: 'Paid', color: colors.success },
  failed: { label: 'Failed', color: colors.destructive },
  cancelled: { label: 'Cancelled', color: colors.textMuted },
};

// Web parity: views/admin/payments/ReconciliationPage.tsx — KPIs plus tabs for
// Vendor Ledger, Item Breakdown, Settlements, and Gateway Sync.
export default function ReconciliationScreen() {
  const [period, setPeriod] = useState<PeriodKey>('90d');
  const [tab, setTab] = useState<Tab>('ledger');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedVendor, setSelectedVendor] = useState<string | undefined>();
  const [detail, setDetail] = useState<Settlement | null>(null);
  const { show } = useToast();

  const range = useMemo(() => {
    const days = PERIODS[period].days;
    const to = new Date(LOADED_AT);
    const from = days ? new Date(LOADED_AT - days * 86400000) : new Date('2000-01-01');
    return { from: from.toISOString(), to: to.toISOString() };
  }, [period]);

  // Settlement eligibility must never be gated by the page's display period --
  // that's a reporting lens, not a payout rule. A vendor's paid orders from
  // outside the selected window should still be payable the moment an admin
  // opens "Pay Now"; only the modal's own date fields (editable) should ever
  // narrow what a settlement actually includes.
  const fullHistoryRange = useMemo(
    () => ({ from: new Date('2000-01-01').toISOString(), to: new Date(LOADED_AT).toISOString() }),
    [],
  );

  const {
    data: ledger = [],
    isLoading: ledgerLoading,
    error: ledgerError,
    refetch: refetchLedger,
  } = useVendorLedger(range.from, range.to);
  const {
    data: settlements = [],
    isLoading: settlementsLoading,
    error: settlementsError,
    refetch: refetchSettlements,
  } = useAdminSettlements(statusFilter);

  // "Who's owed money" and settlement status must reflect new payments and
  // admin actions live, without a manual refresh -- this is the ASAP-payout
  // view, so a stale ledger defeats the point.
  useRealtimeTable(
    'orders',
    [['admin-vendor-ledger'], ['admin-settlement-orders'], ['admin-vendor-orders']],
    'reconciliation-orders',
  );
  useRealtimeTable(
    'vendor_settlements',
    [['admin-settlements'], ['admin-vendor-ledger'], ['admin-vendor-orders']],
    'reconciliation-settlements',
  );

  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerState, setLedgerState] = useState<'all' | 'unsettled' | 'settled'>('all');
  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return ledger.filter((r) => {
      if (ledgerState === 'unsettled' && !(r.pending_payout > 0)) return false;
      if (ledgerState === 'settled' && r.pending_payout > 0) return false;
      if (!q) return true;
      return [r.vendor_display_id, r.vendor_id, r.business_name].some((v) =>
        (v ?? '').toString().toLowerCase().includes(q),
      );
    });
  }, [ledger, ledgerSearch, ledgerState]);

  const kpis = useMemo(() => {
    const totalPayouts = ledger.reduce((s, r) => s + Number(r.period_payout || 0), 0);
    const pendingPayout = ledger.reduce((s, r) => s + Number(r.pending_payout || 0), 0);
    const vatCollected = ledger.reduce((s, r) => s + Number(r.period_vat || 0), 0);
    const otherChargesCollected = ledger.reduce(
      (s, r) => s + Number(r.period_delivery_fee || 0) + Number(r.period_custom_charges || 0),
      0,
    );
    const vendorCount = ledger.length;
    return {
      totalPayouts,
      pendingPayout,
      vendorCount,
      averagePayout: vendorCount ? totalPayouts / vendorCount : 0,
      vatCollected,
      otherChargesCollected,
    };
  }, [ledger]);

  const handleExport = async () => {
    if (!ledger.length) return show('info', 'Nothing to export');
    try {
      await exportCsvFile(
        ledger.map((r) => ({
          vendor: r.business_name || '',
          vendor_id: r.vendor_display_id || '',
          paid_orders: r.orders_count,
          gross_sales: r.lifetime_gross,
          commission: r.lifetime_commission,
          vat_collected: r.lifetime_vat,
          delivery_fee_collected: r.lifetime_delivery_fee,
          custom_charges_collected: r.lifetime_custom_charges,
          lifetime_payout: r.lifetime_payout,
          pending_payout: r.pending_payout,
          last_paid: r.last_payment_at || '',
        })),
        'vendor_reconciliation',
        'Export vendor ledger',
      );
      show('success', 'Vendor ledger exported');
    } catch (e: any) {
      show('error', e?.message || 'Export failed');
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Vendor Reconciliation' }} />
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Vendor Reconciliation</Text>
          <Text style={styles.subtitle}>
            Track vendor earnings, commissions and payout settlements.
          </Text>
        </View>
        <Button
          title="New Settlement"
          size="sm"
          fullWidth={false}
          icon={<Ionicons name="add" size={14} color={colors.textOnPrimary} />}
          onPress={() => {
            setSelectedVendor(undefined);
            setCreateOpen(true);
          }}
        />
      </View>
      <View style={styles.headerBtns}>
        <ChipRow<PeriodKey>
          value={period}
          onChange={setPeriod}
          options={Object.entries(PERIODS).map(([k, p]) => ({ value: k as PeriodKey, label: p.label }))}
        />
        <Button
          title="Export ledger"
          variant="outline"
          size="sm"
          fullWidth={false}
          icon={<Ionicons name="download-outline" size={14} color={colors.primary} />}
          onPress={handleExport}
        />
      </View>

      <View style={styles.statGrid}>
        <PaymentStatCard
          label="Total Payouts"
          value={formatNaira(kpis.totalPayouts)}
          hint={PERIODS[period].label}
        />
        <PaymentStatCard
          label="Average Payout"
          value={formatNaira(kpis.averagePayout)}
          hint="per vendor"
        />
        <PaymentStatCard
          label="Vendors Paid"
          value={kpis.vendorCount}
          hint="with paid orders"
        />
        <PaymentStatCard
          label="Pending Payout"
          value={formatNaira(kpis.pendingPayout)}
          hint="awaiting settlement"
          tone={colors.warning}
        />
        <PaymentStatCard
          label="VAT Collected"
          value={formatNaira(kpis.vatCollected)}
          hint={`${PERIODS[period].label} · remit to government`}
        />
        <PaymentStatCard
          label="Other Charges"
          value={formatNaira(kpis.otherChargesCollected)}
          hint={`${PERIODS[period].label} · delivery + custom charges`}
        />
      </View>

      <ChipRow<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'ledger', label: 'Vendor Ledger' },
          { value: 'items', label: 'Item Breakdown' },
          { value: 'settlements', label: 'Settlements' },
          { value: 'gateway', label: 'Gateway Sync' },
        ]}
      />

      {tab === 'ledger' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Reconciliation History</Text>
          <Text style={styles.cardSubtitle}>
            Lifetime earnings and outstanding balances per vendor.
          </Text>
          <AdminErrorBox
            error={ledgerError}
            title="Unable to load vendor ledger"
            onRetry={() => refetchLedger()}
          />
          <SearchInput
            value={ledgerSearch}
            onChange={setLedgerSearch}
            placeholder="Search by vendor ID, name…"
          />
          <ChipRow
            value={ledgerState}
            onChange={setLedgerState}
            options={[
              { value: 'all', label: 'All vendors' },
              { value: 'unsettled', label: 'Unsettled (paid orders owed)' },
              { value: 'settled', label: 'Settled (nothing owed)' },
            ]}
          />
          <VendorLedgerList
            rows={filteredLedger}
            loading={ledgerLoading}
            onSettle={(vendorId) => {
              setSelectedVendor(vendorId);
              setCreateOpen(true);
            }}
          />
        </View>
      )}

      {tab === 'items' && <ItemBreakdownTab from={range.from} to={range.to} vendors={ledger} />}

      {tab === 'settlements' && (
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Settlements</Text>
              <Text style={styles.cardSubtitle}>
                Payout batches created from paid, unsettled orders.
              </Text>
            </View>
          </View>
          <ChipRow
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All statuses' },
              { value: 'pending', label: 'Pending' },
              { value: 'paid', label: 'Paid' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
          />
          <AdminErrorBox
            error={settlementsError}
            title="Unable to load settlements"
            onRetry={() => refetchSettlements()}
          />
          <SettlementsList rows={settlements} loading={settlementsLoading} onView={setDetail} />
        </View>
      )}

      {tab === 'gateway' && <GatewayTab from={range.from} to={range.to} />}

      {createOpen && (
        <CreateSettlementModal
          visible
          onClose={() => setCreateOpen(false)}
          vendors={ledger}
          defaultVendorId={selectedVendor}
          defaultFrom={fullHistoryRange.from}
          defaultTo={fullHistoryRange.to}
        />
      )}
      {detail && (
        <SettlementDetailModal key={detail.id} settlement={detail} onClose={() => setDetail(null)} />
      )}
    </ScrollView>
  );
}

// ─── Vendor ledger (VendorLedgerTable parity) ───

export function SettlementsList({
  rows,
  loading,
  onView,
}: {
  rows: Settlement[];
  loading?: boolean;
  onView: (s: Settlement) => void;
}) {
  if (loading) {
    return <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />;
  }
  if (!rows.length) {
    return (
      <Text style={styles.empty}>No settlements yet. Create one from the vendor ledger.</Text>
    );
  }
  return (
    <View style={{ marginTop: spacing.sm }}>
      {rows.map((s) => {
        const st = SETTLEMENT_STATUS[s.status] || SETTLEMENT_STATUS.pending;
        return (
          <Pressable key={s.id} style={styles.settlementRow} onPress={() => onView(s)}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.td, styles.mono]}>{s.settlement_number}</Text>
              <Text style={styles.meta}>
                {s.vendor_name || '—'} · {formatDate(s.period_start)} – {formatDate(s.period_end)}
              </Text>
              <Text style={styles.meta}>
                {s.source_type === 'deals' ? `${s.participants_count ?? 0} participants` : `${s.orders_count} orders`} ·{' '}
                Net {formatNaira(s.net_payout)}
              </Text>
            </View>
            <StatusPill label={s.status} color={st.color} />
            <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
          </Pressable>
        );
      })}
    </View>
  );
}

function VendorLedgerList({
  rows,
  loading,
  onSettle,
}: {
  rows: VendorLedgerRow[];
  loading?: boolean;
  onSettle: (vendorId: string) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (loading) {
    return <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />;
  }
  if (!rows.length) {
    return <Text style={styles.empty}>No vendors with paid orders yet.</Text>;
  }
  return (
    <View>
      {rows.map((r) => (
        <View key={r.vendor_id} style={styles.vendorRow}>
          <Pressable style={styles.vendorHeader} onPress={() => toggle(r.vendor_id)}>
            <Ionicons
              name={expanded.has(r.vendor_id) ? 'chevron-down' : 'chevron-forward'}
              size={14}
              color={colors.textMuted}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.tdStrong}>{r.business_name || 'Unnamed Vendor'}</Text>
              <Text style={styles.meta}>{r.vendor_display_id || '—'}</Text>
            </View>
            <Button
              title="Pay Now"
              variant="outline"
              size="sm"
              fullWidth={false}
              disabled={r.pending_payout <= 0}
              onPress={() => onSettle(r.vendor_id)}
            />
          </Pressable>
          <View style={styles.vendorStats}>
            <RowLine label="Paid orders" value={String(r.orders_count)} />
            <RowLine label="Gross sales" value={formatNaira(r.lifetime_gross)} />
            <RowLine label="Commission" value={formatNaira(r.lifetime_commission)} />
            <RowLine label="VAT" value={formatNaira(r.lifetime_vat)} />
            <RowLine
              label="Other charges"
              value={formatNaira(r.lifetime_delivery_fee + r.lifetime_custom_charges)}
            />
            <RowLine label="Lifetime payout" value={formatNaira(r.lifetime_payout)} strong />
            <View style={styles.pendingRow}>
              <Text style={styles.meta}>Pending</Text>
              {r.pending_payout > 0 ? (
                <StatusPill label={formatNaira(r.pending_payout)} color={colors.warning} />
              ) : (
                <Text style={styles.meta}>—</Text>
              )}
            </View>
            <RowLine
              label="Last paid"
              value={r.last_payment_at ? formatDate(r.last_payment_at) : '—'}
            />
          </View>
          {expanded.has(r.vendor_id) && <VendorOrdersPanel vendorId={r.vendor_id} />}
        </View>
      ))}
    </View>
  );
}

const settlementBadge = (o: { settlement_id: string | null; settled_at: string | null; settlement_number?: string | null }) => {
  if (o.settled_at) {
    return <StatusPill label={`Settled${o.settlement_number ? ` · ${o.settlement_number}` : ''}`} color={colors.success} />;
  }
  if (o.settlement_id) {
    return <StatusPill label={`In batch${o.settlement_number ? ` · ${o.settlement_number}` : ''}`} color={colors.info} />;
  }
  return <StatusPill label="Unsettled" color={colors.warning} />;
};

/** Expanded per-order rows for one vendor: every paid order, its paying
 * customer, and a checkbox to settle a hand-picked subset (or one order)
 * into its own settlement batch. */
function VendorOrdersPanel({ vendorId }: { vendorId: string }) {
  const { data: orders = [], isLoading, error } = useVendorOrders(vendorId);
  const { settleOrders } = useReconciliationMutations();
  const { show } = useToast();
  const [selected, setSelected] = useState<Set<string>>(new Set());

  if (isLoading) {
    return <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.sm }} />;
  }
  if (error) {
    return <Text style={styles.errorText}>Could not load orders for this vendor.</Text>;
  }
  if (!orders.length) {
    return <Text style={styles.meta}>No paid orders for this vendor.</Text>;
  }

  const toggleOrder = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const unsettled = orders.filter((o) => !o.settlement_id);
  const selectedOrders = unsettled.filter((o) => selected.has(o.id));
  const selectedPayout = selectedOrders.reduce((s, o) => s + Number(o.vendor_payout || 0), 0);
  const allUnsettledSelected = unsettled.length > 0 && selected.size === unsettled.length;

  return (
    <View style={styles.ordersPanel}>
      {unsettled.length > 0 && (
        <Pressable style={styles.selectAllRow} onPress={() =>
          setSelected(allUnsettledSelected ? new Set() : new Set(unsettled.map((o) => o.id)))
        }>
          <Ionicons
            name={allUnsettledSelected ? 'checkbox' : 'square-outline'}
            size={16}
            color={colors.primary}
          />
          <Text style={styles.meta}>Select all unsettled orders</Text>
        </Pressable>
      )}
      {orders.map((o) => (
        <View key={o.id} style={styles.orderRow}>
          <Pressable
            onPress={() => !o.settlement_id && toggleOrder(o.id)}
            hitSlop={4}
            disabled={!!o.settlement_id}
          >
            <Ionicons
              name={selected.has(o.id) ? 'checkbox' : 'square-outline'}
              size={16}
              color={o.settlement_id ? colors.textFaint : colors.primary}
            />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[styles.td, styles.mono]}>{o.order_number}</Text>
            <Text style={styles.meta}>
              {formatDate(o.created_at)} · {o.customer_name || o.sme_identifier || '—'}
            </Text>
            <Text style={styles.meta}>
              Total {formatNaira(o.total_amount)} · Payout {formatNaira(o.vendor_payout)}
            </Text>
          </View>
          {settlementBadge(o)}
        </View>
      ))}
      {selectedOrders.length > 0 && (
        <View style={styles.settleBar}>
          <Text style={styles.meta}>
            {selectedOrders.length} order{selectedOrders.length === 1 ? '' : 's'} selected ·{' '}
            {formatNaira(selectedPayout)} payout
          </Text>
          <Button
            title={settleOrders.isPending ? 'Settling…' : 'Settle selected'}
            size="sm"
            fullWidth={false}
            disabled={settleOrders.isPending}
            onPress={() =>
              settleOrders
                .mutateAsync({ orderIds: selectedOrders.map((o) => o.id) })
                .then(() => setSelected(new Set()))
                .catch((e: any) => show('error', friendlyReconError(e)))
            }
          />
        </View>
      )}
    </View>
  );
}

// ─── Item breakdown (ItemBreakdownTab parity) ───

function ItemBreakdownTab({
  from,
  to,
  vendors,
}: {
  from: string;
  to: string;
  vendors: VendorLedgerRow[];
}) {
  const [vendorId, setVendorId] = useState('all');
  const { data: items = [], isLoading, error, refetch } = useItemLedger(
    from,
    to,
    vendorId === 'all' ? undefined : vendorId,
  );
  const { show } = useToast();

  const handleExport = async () => {
    if (!items.length) return show('info', 'Nothing to export');
    try {
      await exportCsvFile(
        items.map((i) => ({
          product: i.product_name,
          category: i.category_name || '',
          vendor: i.vendor_name || '',
          units_sold: i.units_sold,
          orders_count: i.orders_count,
          gross_sales: i.gross_sales,
          commission_total: i.commission_total,
          vendor_payout: i.vendor_payout,
        })),
        'item_reconciliation',
        'Export item breakdown',
      );
      show('success', 'Item breakdown exported');
    } catch (e: any) {
      show('error', e?.message || 'Export failed');
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHeaderRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Item Breakdown</Text>
          <Text style={styles.cardSubtitle}>
            Revenue and payout per product — commission/payout are pro-rated from each order’s
            total, since they’re only ever recorded per order, not per line item.
          </Text>
        </View>
        <Button
          title="Export"
          variant="outline"
          size="sm"
          fullWidth={false}
          icon={<Ionicons name="download-outline" size={14} color={colors.primary} />}
          onPress={handleExport}
        />
      </View>
      <ChipRow
        value={vendorId}
        onChange={setVendorId}
        options={[
          { value: 'all', label: 'All vendors' },
          ...vendors.map((v) => ({ value: v.vendor_id, label: v.business_name || 'Unnamed Vendor' })),
        ]}
      />
      <AdminErrorBox
        error={error}
        title="Unable to load item breakdown"
        onRetry={() => refetch()}
      />
      {isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
      ) : !items.length ? (
        <Text style={styles.empty}>No paid orders in this range.</Text>
      ) : (
        <View style={{ marginTop: spacing.xs }}>
          {items.map((i) => (
            <View key={`${i.product_id}-${i.vendor_id}`} style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.tdStrong} numberOfLines={1}>{i.product_name}</Text>
                <Text style={styles.meta}>
                  {i.category_name || 'Uncategorized'} · {i.vendor_name || 'Unknown'}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.tdStrong}>{formatNaira(i.vendor_payout)}</Text>
                <Text style={styles.meta}>
                  {i.units_sold} units · {i.orders_count} orders · gross {formatNaira(i.gross_sales)} ·
                  comm {formatNaira(i.commission_total)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// ─── Gateway sync (GatewayReconciliationTab parity) ───

const MATCH_LABELS: Record<string, { label: string; color: string }> = {
  matched: { label: 'Matched', color: colors.success },
  amount_mismatch: { label: 'Amount mismatch', color: colors.destructive },
  missing_in_platform: { label: 'Missing in platform', color: colors.destructive },
  unmatched: { label: 'Unmatched', color: colors.textMuted },
};

function GatewayTab({ from, to }: { from: string; to: string }) {
  const [matchStatus, setMatchStatus] = useState('all');
  const [search, setSearch] = useState('');
  const { show } = useToast();

  const { data: summary, error: summaryError } = useGatewayReconSummary(from, to);
  const {
    data: rows = [],
    isLoading,
    error: rowsError,
    refetch: refetchRows,
  } = useGatewayTransactions(from, to, matchStatus, search);
  const { data: missing = [], error: missingError } = useOrdersMissingAtGateway(from, to);
  const sync = useGatewaySync();

  const handleExport = async () => {
    if (!rows.length) return show('info', 'Nothing to export');
    try {
      await exportCsvFile(
        rows.map((r) => ({
          gateway_order_no: r.gateway_order_no,
          merchant_order_no: r.merchant_order_no || '',
          created: r.gateway_created_at || '',
          status: r.status || '',
          gross: r.order_amount,
          fee: r.fee_amount,
          net: r.net_amount,
          match_status: r.match_status,
          amount_diff: r.amount_diff ?? '',
          note: r.match_note || '',
        })),
        'gateway_reconciliation',
        'Export gateway transactions',
      );
      show('success', 'Gateway transactions exported');
    } catch (e: any) {
      show('error', e?.message || 'Export failed');
    }
  };

  return (
    <View>
      <AdminErrorBox error={summaryError} title="Unable to load gateway summary" />
      <AdminErrorBox
        error={rowsError}
        title="Unable to load gateway transactions"
        onRetry={() => refetchRows()}
      />
      <AdminErrorBox error={missingError} title="Unable to load orders missing at gateway" />
      {(sync as any).error && (
        <AdminErrorBox error={(sync as any).error} title="Gateway sync failed" />
      )}

      <View style={styles.statGrid}>
        <PaymentStatCard label="Gateway transactions" value={summary?.total ?? 0} />
        <PaymentStatCard label="Matched" value={summary?.matched ?? 0} tone={colors.success} />
        <PaymentStatCard
          label="Discrepancies"
          value={(summary?.amount_mismatch ?? 0) + (summary?.missing_in_platform ?? 0)}
          tone={colors.destructive}
        />
        <PaymentStatCard
          label="Missing at gateway"
          value={summary?.missing_at_gateway ?? 0}
          tone={colors.warning}
        />
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Gateway Transactions (PalmPay)</Text>
            <Text style={styles.cardSubtitle}>
              Last synced {formatDateTime(summary?.last_synced_at)} · Gateway gross{' '}
              {formatNaira(summary?.gateway_gross ?? 0)} · net {formatNaira(summary?.gateway_net ?? 0)}
            </Text>
          </View>
          <Button
            title={sync.isPending ? 'Syncing…' : 'Sync now'}
            size="sm"
            fullWidth={false}
            disabled={sync.isPending}
            icon={<Ionicons name="refresh" size={14} color={colors.textOnPrimary} />}
            onPress={() =>
              sync
                .mutateAsync({ from, to })
                .then(() => show('success', 'Gateway sync complete'))
                .catch((e: any) => show('error', friendlyReconError(e)))
            }
          />
        </View>
        <SearchInput value={search} onChange={setSearch} placeholder="Search reference" />
        <ChipRow
          value={matchStatus}
          onChange={setMatchStatus}
          options={[
            { value: 'all', label: 'All results' },
            { value: 'matched', label: 'Matched' },
            { value: 'amount_mismatch', label: 'Amount mismatch' },
            { value: 'missing_in_platform', label: 'Missing in platform' },
            { value: 'unmatched', label: 'Unmatched' },
          ]}
        />
        {isLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
        ) : !rows.length ? (
          <Text style={styles.empty}>
            No gateway transactions for this period. Run a sync to pull them from PalmPay.
          </Text>
        ) : (
          <View>
            {rows.map((r) => {
              const m = MATCH_LABELS[r.match_status] ?? MATCH_LABELS.unmatched;
              return (
                <View key={r.id} style={styles.gatewayRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.td, styles.mono]} numberOfLines={1}>
                      {r.gateway_order_no}
                    </Text>
                    <Text style={styles.meta}>
                      {r.merchant_order_no || '—'} · {formatDateTime(r.gateway_created_at)}
                    </Text>
                    <Text style={styles.meta}>
                      Gross {formatNaira(r.order_amount)} · Fee {formatNaira(r.fee_amount)} · Net{' '}
                      {formatNaira(r.net_amount)} · {r.status || '—'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <StatusPill label={m.label} color={m.color} />
                    {r.amount_diff ? (
                      <Text style={styles.meta}>Δ {formatNaira(r.amount_diff)}</Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}
        <Button
          title="Export CSV"
          variant="outline"
          size="sm"
          fullWidth={false}
          icon={<Ionicons name="download-outline" size={14} color={colors.primary} />}
          onPress={handleExport}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Paid orders missing at gateway</Text>
        <Text style={styles.cardSubtitle}>
          Orders marked paid on the platform with no matching PalmPay transaction in this window.
        </Text>
        {!missing.length ? (
          <Text style={styles.empty}>
            No discrepancies — every paid order has a gateway record.
          </Text>
        ) : (
          <View style={{ marginTop: spacing.xs }}>
            {missing.map((o) => (
              <View key={o.order_id} style={styles.gatewayRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.td, styles.mono]}>{o.order_number || '—'}</Text>
                  <Text style={styles.meta}>
                    {o.purchase_order_id || '—'} · {o.customer_name || '—'} · {o.vendor_name || '—'}
                  </Text>
                  <Text style={styles.meta}>{formatDateTime(o.created_at)}</Text>
                </View>
                <Text style={styles.tdStrong}>{formatNaira(o.total_amount)}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

// ─── Create settlement (CreateSettlementModal parity) ───

interface DeductionRow {
  reason: string;
  amount: string;
}

function CreateSettlementModal({
  visible,
  onClose,
  vendors,
  defaultVendorId,
  defaultFrom,
  defaultTo,
}: {
  visible: boolean;
  onClose: () => void;
  vendors: VendorLedgerRow[];
  defaultVendorId?: string;
  defaultFrom: string;
  defaultTo: string;
}) {
  const [vendorId, setVendorId] = useState(defaultVendorId || '');
  const [from, setFrom] = useState(defaultFrom.slice(0, 10));
  const [to, setTo] = useState(defaultTo.slice(0, 10));
  const [notes, setNotes] = useState('');
  const [deductions, setDeductions] = useState<DeductionRow[]>([]);

  const preview = useSettlementPreview();
  const { createSettlement } = useReconciliationMutations();

  const isoRange = useMemo(
    () => ({
      from: new Date(`${from}T00:00:00`).toISOString(),
      to: new Date(`${to}T23:59:59`).toISOString(),
    }),
    [from, to],
  );

  const deductionTotal = deductions.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
  const data = preview.data;
  const netPayout = (data?.net_payout || 0) - deductionTotal;

  // Auto-load the breakdown as soon as a vendor / period is chosen so the admin
  // does not have to discover the Preview button before creating a settlement.
  React.useEffect(() => {
    if (!vendorId) return;
    const t = setTimeout(() => {
      preview.mutate({ vendorId, from: isoRange.from, to: isoRange.to });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, vendorId, isoRange.from, isoRange.to]);

  const handleCreate = async () => {
    if (!vendorId || !data || data.orders_count === 0) return;
    try {
      await createSettlement.mutateAsync({
        vendorId,
        from: isoRange.from,
        to: isoRange.to,
        deductions: deductions
          .filter((d) => Number(d.amount) > 0)
          .map((d) => ({ reason: d.reason || 'Adjustment', amount: Number(d.amount) })),
        notes: notes || undefined,
      });
      onClose();
    } catch {
      // error surfaced inline
    }
  };

  return (
    <SheetModal visible={visible} onClose={onClose} title="Create New Settlement">
      <Text style={styles.meta}>
        Group all unsettled paid orders for a vendor within a period into a single payout batch.
      </Text>
      <AdminErrorBox error={preview.error} title="Preview failed" />
      <AdminErrorBox error={createSettlement.error} title="Could not create settlement" />

      <Text style={styles.fieldLabel}>Vendor</Text>
      <ChipRow
        value={vendorId}
        onChange={setVendorId}
        options={vendors.map((v) => ({
          value: v.vendor_id,
          label: `${v.business_name || 'Unnamed Vendor'} — pending ${formatNaira(v.pending_payout)}`,
        }))}
      />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>From</Text>
          <TextInput
            style={styles.input}
            value={from}
            onChangeText={setFrom}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.textFaint}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>To</Text>
          <TextInput
            style={styles.input}
            value={to}
            onChangeText={setTo}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.textFaint}
          />
        </View>
      </View>

      {!vendorId && (
        <Text style={[styles.meta, { marginTop: spacing.sm }]}>
          Select a vendor and a period — the payout breakdown loads automatically, then you can
          create the settlement.
        </Text>
      )}
      {vendorId && !data && preview.isPending && (
        <Text style={[styles.meta, { marginTop: spacing.sm }]}>Loading payout breakdown…</Text>
      )}

      {data && (
        <View style={styles.previewBox}>
          <RowLine label="Eligible orders" value={String(data.orders_count)} />
          <RowLine label="Gross subtotal" value={formatNaira(data.gross_sales)} />
          <RowLine label="Platform commission" value={`-${formatNaira(data.commission_total)}`} />
          <RowLine label="Deductions" value={`-${formatNaira(deductionTotal)}`} />
          <RowLine label="Net vendor payout" value={formatNaira(netPayout)} strong />
          {data.orders_count === 0 && (
            <Text style={styles.errorText}>No unsettled paid orders in this period.</Text>
          )}
          <Text style={[styles.meta, { marginTop: spacing.xs }]}>
            Collected from the buyer on top of the subtotal, retained entirely by the platform --
            not part of the vendor payout above:
          </Text>
          <RowLine
            label="VAT collected (remit to government)"
            value={formatNaira(data.vat_total)}
          />
          <RowLine label="Delivery fee collected" value={formatNaira(data.delivery_fee_total)} />
          <RowLine
            label="Custom charges collected"
            value={formatNaira(data.custom_charges_total)}
          />
        </View>
      )}

      <View style={styles.cardHeaderRow}>
        <Text style={styles.fieldLabel}>Deductions / adjustments</Text>
        <Button
          title="Add"
          variant="outline"
          size="sm"
          fullWidth={false}
          icon={<Ionicons name="add" size={14} color={colors.primary} />}
          onPress={() => setDeductions([...deductions, { reason: '', amount: '' }])}
        />
      </View>
      {deductions.map((d, i) => (
        <View key={i} style={styles.deductionRow}>
          <TextInput
            style={[styles.input, { flex: 1, marginTop: 0 }]}
            placeholder="Reason (e.g. refund on ORD-123)"
            value={d.reason}
            onChangeText={(v) =>
              setDeductions(deductions.map((x, j) => (j === i ? { ...x, reason: v } : x)))
            }
            placeholderTextColor={colors.textFaint}
          />
          <TextInput
            style={[styles.input, { width: 90, marginTop: 0 }]}
            placeholder="Amount"
            keyboardType="numeric"
            value={d.amount}
            onChangeText={(v) =>
              setDeductions(deductions.map((x, j) => (j === i ? { ...x, amount: v } : x)))
            }
            placeholderTextColor={colors.textFaint}
          />
          <Pressable
            onPress={() => setDeductions(deductions.filter((_, j) => j !== i))}
            hitSlop={8}
          >
            <Ionicons name="trash-outline" size={16} color={colors.destructive} />
          </Pressable>
        </View>
      ))}

      <Text style={styles.fieldLabel}>Notes</Text>
      <TextInput
        style={[styles.input, { height: 64, textAlignVertical: 'top', paddingTop: spacing.sm }]}
        value={notes}
        onChangeText={setNotes}
        multiline
        placeholder="Optional internal note"
        placeholderTextColor={colors.textFaint}
      />

      <View style={styles.modalActions}>
        <Text style={[styles.meta, { flex: 1 }]}>
          {!vendorId
            ? 'Select a vendor to continue.'
            : !data
              ? 'Loading the payout breakdown for this period…'
              : data.orders_count === 0
                ? 'No unsettled paid orders in this period — adjust the dates.'
                : `Ready: ${data.orders_count} order(s) · ${formatNaira(netPayout)} net payout.`}
        </Text>
        <Button title="Cancel" variant="outline" size="sm" fullWidth={false} onPress={onClose} />
        <Button
          title={createSettlement.isPending ? 'Creating…' : 'Create Settlement'}
          size="sm"
          fullWidth={false}
          disabled={!data || data.orders_count === 0 || createSettlement.isPending}
          onPress={handleCreate}
        />
      </View>
    </SheetModal>
  );
}

// ─── Settlement detail (SettlementDetailModal parity) ───

function SettlementDetailModal({
  settlement,
  onClose,
}: {
  settlement: Settlement | null;
  onClose: () => void;
}) {
  const { data, isLoading } = useSettlementOrders(settlement?.id);
  const { markPaid, cancelSettlement } = useReconciliationMutations();
  const { show } = useToast();
  const [reference, setReference] = useState('');

  if (!settlement) return null;
  const isPaid = settlement.status === 'paid';
  const st = SETTLEMENT_STATUS[settlement.status] || SETTLEMENT_STATUS.pending;

  return (
    <SheetModal
      visible={!!settlement}
      onClose={onClose}
      title={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text style={styles.sheetTitle}>{settlement.settlement_number}</Text>
          <StatusPill label={settlement.status} color={st.color} />
        </View>
      }
    >
      <Text style={styles.meta}>
        {settlement.vendor_name} · {formatDate(settlement.period_start)} –{' '}
        {formatDate(settlement.period_end)}
      </Text>

      <View style={styles.previewBox}>
        <RowLine label="Orders" value={String(settlement.orders_count)} />
        <RowLine label="Gross subtotal" value={formatNaira(settlement.gross_sales)} />
        <RowLine label="Platform commission" value={`-${formatNaira(settlement.commission_total)}`} />
        <RowLine label="Deductions" value={`-${formatNaira(settlement.deductions_total)}`} />
        <RowLine label="Total disbursement" value={formatNaira(settlement.net_payout)} strong />
        {settlement.payment_reference ? (
          <Text style={styles.meta}>Reference: {settlement.payment_reference}</Text>
        ) : null}
        {settlement.paid_at ? (
          <Text style={styles.meta}>Paid {formatDateTime(settlement.paid_at)}</Text>
        ) : null}
        <Text style={[styles.meta, { marginTop: spacing.xs }]}>
          Collected from the buyer on top of the subtotal, retained entirely by the platform --
          not part of the disbursement above:
        </Text>
        <RowLine
          label="VAT collected (remit to government)"
          value={formatNaira(settlement.vat_total)}
        />
        <RowLine label="Delivery fee collected" value={formatNaira(settlement.delivery_fee_total)} />
        <RowLine
          label="Custom charges collected"
          value={formatNaira(settlement.custom_charges_total)}
        />
      </View>

      <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>Included orders</Text>
      {isLoading ? (
        <Text style={styles.meta}>Loading orders…</Text>
      ) : (
        <View>
          {(data?.orders || []).map((o: any) => (
            <View key={o.id} style={styles.orderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.td, styles.mono]}>
                  {o.order_number || o.purchase_order_id || o.id.slice(0, 8)}
                </Text>
                <Text style={styles.meta}>{formatDate(o.created_at)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.tdStrong}>{formatNaira(o.vendor_payout ?? 0)}</Text>
                <Text style={styles.meta}>
                  gross {formatNaira(o.subtotal ?? o.total_amount ?? 0)} · fee{' '}
                  {formatNaira(o.admin_fee ?? 0)} · vat {formatNaira(o.vat_amount ?? 0)} · del{' '}
                  {formatNaira(o.delivery_fee ?? 0)} · custom{' '}
                  {formatNaira(sumCustomCharges(o.applied_charge_rules))}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {!!data?.deductions?.length && (
        <View style={{ marginTop: spacing.sm }}>
          <Text style={styles.sectionLabel}>Deductions</Text>
          {data.deductions.map((d: any) => (
            <RowLine key={d.id} label={d.reason} value={`-${formatNaira(d.amount)}`} />
          ))}
        </View>
      )}

      {!isPaid && settlement.status !== 'cancelled' && (
        <View style={{ marginTop: spacing.md }}>
          <Text style={styles.fieldLabel}>Payment reference</Text>
          <TextInput
            style={styles.input}
            value={reference}
            onChangeText={setReference}
            placeholder="Bank transfer / PalmPay reference"
            placeholderTextColor={colors.textFaint}
          />
          <View style={styles.modalActions}>
            <Button
              title="Cancel Settlement"
              variant="outline"
              size="sm"
              fullWidth={false}
              disabled={cancelSettlement.isPending}
              onPress={async () => {
                try {
                  await cancelSettlement.mutateAsync({
                    id: settlement.id,
                    reason: 'Cancelled by admin',
                  });
                  onClose();
                } catch (e: any) {
                  show('error', friendlyReconError(e));
                }
              }}
            />
            <Button
              title={markPaid.isPending ? 'Saving…' : 'Mark as Paid'}
              size="sm"
              fullWidth={false}
              disabled={!reference || markPaid.isPending}
              onPress={async () => {
                try {
                  await markPaid.mutateAsync({ id: settlement.id, reference });
                  onClose();
                } catch (e: any) {
                  show('error', friendlyReconError(e));
                }
              }}
            />
          </View>
        </View>
      )}
      {(isPaid || settlement.status === 'cancelled') && (
        <View style={styles.modalActions}>
          <Button title="Close" variant="outline" size="sm" fullWidth={false} onPress={onClose} />
        </View>
      )}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  headerBtns: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginVertical: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  cardTitle: { ...typography.h3, color: colors.text },
  cardSubtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  td: { ...typography.caption, color: colors.text },
  tdStrong: { ...typography.captionStrong, color: colors.text },
  meta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  mono: { fontVariant: ['tabular-nums'] },
  errorText: { ...typography.caption, color: colors.destructive, paddingVertical: spacing.sm },
  settlementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  vendorRow: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  vendorHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  vendorStats: { marginTop: spacing.xs },
  pendingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3 },
  ordersPanel: {
    marginTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  selectAllRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.xs },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  settleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    padding: spacing.sm,
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  gatewayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  previewBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginTop: spacing.sm,
  },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    height: 42,
    marginTop: 4,
  },
  deductionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  modalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  sectionLabel: { ...typography.captionStrong, color: colors.textMuted },
  sheetTitle: { ...typography.h3, color: colors.text },
  empty: { ...typography.body, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
});
