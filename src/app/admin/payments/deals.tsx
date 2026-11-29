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
  useDealSettlementMutations,
  useDealSettlementParticipants,
  useDealSettlementPreview,
  useDealSettlements,
  useDealTransactions,
  useDealVendorLedger,
  useRealtimeTable,
  type DealLedgerRow,
  type DealTransactionPayoutStatus,
  type DealType,
  type Settlement,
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

const PERIODS: Record<PeriodKey, { label: string; days: number | null }> = {
  '30d': { label: 'Last 30 days', days: 30 },
  '90d': { label: 'Last 90 days', days: 90 },
  '12m': { label: 'Last 12 months', days: 365 },
  all: { label: 'All time', days: null },
};

const PAYOUT_STATUS: Record<DealTransactionPayoutStatus, { label: string; color: string }> = {
  not_yet_eligible: { label: 'Not Yet Eligible', color: colors.textMuted },
  unsettled: { label: 'Unsettled', color: colors.warning },
  pending_payment: { label: 'Pending Payment', color: colors.info },
  paid: { label: 'Paid', color: colors.success },
};

const LOADED_AT = Date.now();

const SETTLEMENT_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'Pending', color: colors.warning },
  processing: { label: 'Processing', color: colors.warning },
  paid: { label: 'Paid', color: colors.success },
  failed: { label: 'Failed', color: colors.destructive },
  cancelled: { label: 'Cancelled', color: colors.textMuted },
};

// Web parity: views/admin/payments/DealsPayoutsPage.tsx — Group Buy / Price
// Lock payout tracking, each with Transactions / Vendor Ledger / Settlements.
export default function DealsPayoutsScreen() {
  const [dealType, setDealType] = useState<DealType>('group_buy');
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Deals Payouts' }} />
      <View style={styles.header}>
        <Text style={styles.title}>Deals Payouts</Text>
        <Text style={styles.subtitle}>
          Vendor payout tracking for Group Buy and Price Lock sales — these never create an order,
          so they’re tracked separately from regular order settlements.
        </Text>
        <ChipRow<DealType>
          value={dealType}
          onChange={setDealType}
          options={[
            { value: 'group_buy', label: 'Group Buy' },
            { value: 'price_lock', label: 'Price Lock' },
          ]}
        />
      </View>
      <DealsPayoutsView key={dealType} dealType={dealType} />
    </View>
  );
}

function DealsPayoutsView({ dealType }: { dealType: DealType }) {
  const [tab, setTab] = useState<'transactions' | 'ledger' | 'settlements'>('transactions');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedVendor, setSelectedVendor] = useState<DealLedgerRow | null>(null);
  const [detail, setDetail] = useState<Settlement | null>(null);
  const { show } = useToast();

  const {
    data: ledger = [],
    isLoading: ledgerLoading,
    error: ledgerError,
    refetch: refetchLedger,
  } = useDealVendorLedger(dealType);
  const {
    data: settlements = [],
    isLoading: settlementsLoading,
    error: settlementsError,
    refetch: refetchSettlements,
  } = useDealSettlements(dealType, statusFilter);

  const participantsTable = dealType === 'group_buy' ? 'group_buy_participants' : 'price_lock_participants';
  useRealtimeTable(
    participantsTable,
    [['admin-deal-ledger', dealType], ['admin-deal-transactions', dealType]],
    `deal-payouts-${dealType}`,
  );
  useRealtimeTable(
    'vendor_settlements',
    [
      ['admin-deal-settlements'],
      ['admin-deal-ledger', dealType],
      ['admin-deal-transactions', dealType],
    ],
    `deal-payouts-settlements-${dealType}`,
  );

  const totals = useMemo(() => {
    const lifetimePayout = ledger.reduce((s, r) => s + Number(r.lifetime_payout || 0), 0);
    const pendingPayout = ledger.reduce((s, r) => s + Number(r.pending_payout || 0), 0);
    const lifetimeVat = ledger.reduce((s, r) => s + Number(r.lifetime_vat || 0), 0);
    const lifetimeOtherCharges = ledger.reduce(
      (s, r) => s + Number(r.lifetime_delivery_fee || 0) + Number(r.lifetime_custom_charges || 0),
      0,
    );
    return { lifetimePayout, pendingPayout, vendorCount: ledger.length, lifetimeVat, lifetimeOtherCharges };
  }, [ledger]);

  const handleExport = async () => {
    if (!ledger.length) return show('info', 'Nothing to export');
    try {
      await exportCsvFile(
        ledger.map((r) => ({
          vendor: r.business_name || '',
          vendor_id: r.vendor_display_id || '',
          participants: r.participants_count,
          gross_sales: r.lifetime_gross,
          commission: r.lifetime_commission,
          vat_collected: r.lifetime_vat,
          delivery_fee_collected: r.lifetime_delivery_fee,
          custom_charges_collected: r.lifetime_custom_charges,
          lifetime_payout: r.lifetime_payout,
          pending_payout: r.pending_payout,
          last_paid: r.last_payment_at || '',
        })),
        `${dealType}_payouts`,
        'Export vendor ledger',
      );
      show('success', 'Vendor ledger exported');
    } catch (e: any) {
      show('error', e?.message || 'Export failed');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ChipRow
        value={tab}
        onChange={setTab}
        options={[
          { value: 'transactions', label: 'Transactions' },
          { value: 'ledger', label: 'Vendor Ledger' },
          { value: 'settlements', label: 'Settlements' },
        ]}
      />

      {tab === 'transactions' && <DealTransactionsTab dealType={dealType} />}

      {tab === 'ledger' && (
        <View>
          <View style={styles.statGrid}>
            <PaymentStatCard label="Vendors with earnings" value={totals.vendorCount} />
            <PaymentStatCard label="Lifetime payout" value={formatNaira(totals.lifetimePayout)} />
            <PaymentStatCard
              label="Pending payout"
              value={formatNaira(totals.pendingPayout)}
              tone={colors.primary}
            />
            <PaymentStatCard
              label="VAT collected (remit to government)"
              value={formatNaira(totals.lifetimeVat)}
            />
            <PaymentStatCard
              label="Other charges collected"
              value={formatNaira(totals.lifetimeOtherCharges)}
            />
          </View>
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Vendor Ledger</Text>
                <Text style={styles.cardSubtitle}>
                  Only participants whose deal has been marked &quot;Completed&quot; (and, for Price Lock, who
                  are fully paid) count toward earnings here — this avoids paying out on a deal that
                  never reaches viable scale. See the Transactions tab for all activity, including
                  deals not yet eligible.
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
            <AdminErrorBox
              error={ledgerError}
              title="Unable to load vendor ledger"
              onRetry={() => refetchLedger()}
            />
            {ledgerLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
            ) : !ledger.length ? (
              <Text style={styles.empty}>No vendors with completed deals yet.</Text>
            ) : (
              <View style={{ marginTop: spacing.sm }}>
                {ledger.map((r) => (
                  <View key={r.vendor_id} style={styles.vendorRow}>
                    <View style={styles.vendorHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.tdStrong}>{r.business_name || 'Unnamed Vendor'}</Text>
                        <Text style={styles.meta}>
                          {r.vendor_display_id || '—'} · {r.participants_count} participants
                        </Text>
                      </View>
                      <Button
                        title="Pay Out"
                        variant="outline"
                        size="sm"
                        fullWidth={false}
                        disabled={r.pending_payout <= 0}
                        onPress={() => {
                          setSelectedVendor(r);
                          setCreateOpen(true);
                        }}
                      />
                    </View>
                    <View style={{ marginTop: spacing.xs }}>
                      <RowLine label="Gross sales" value={formatNaira(r.lifetime_gross)} />
                      <RowLine label="Commission" value={formatNaira(r.lifetime_commission)} />
                      <RowLine
                        label="Lifetime payout"
                        value={formatNaira(r.lifetime_payout)}
                        strong
                      />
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
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      )}

      {tab === 'settlements' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Settlements</Text>
          <Text style={styles.cardSubtitle}>
            Payout batches created from completed, unsettled deal participants.
          </Text>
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
          {settlementsLoading ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
          ) : !settlements.length ? (
            <Text style={styles.empty}>
              No settlements yet. Create one from the vendor ledger.
            </Text>
          ) : (
            <View style={{ marginTop: spacing.sm }}>
              {settlements.map((s) => {
                const st = SETTLEMENT_STATUS[s.status] || SETTLEMENT_STATUS.pending;
                return (
                  <Pressable key={s.id} style={styles.settlementRow} onPress={() => setDetail(s)}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.td, styles.mono]}>{s.settlement_number}</Text>
                      <Text style={styles.meta}>
                        {s.vendor_name || '—'} · {s.participants_count ?? 0} participants · Net{' '}
                        {formatNaira(s.net_payout)}
                      </Text>
                    </View>
                    <StatusPill label={s.status} color={st.color} />
                    <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}

      {createOpen && selectedVendor && (
        <CreateDealSettlementModal
          visible
          onClose={() => setCreateOpen(false)}
          dealType={dealType}
          vendor={selectedVendor}
        />
      )}
      {detail && (
        <DealSettlementDetailModal
          key={detail.id}
          settlement={detail}
          onClose={() => setDetail(null)}
        />
      )}
    </ScrollView>
  );
}

// ─── Transactions tab (DealTransactionsTab parity) ───

function DealTransactionsTab({ dealType }: { dealType: DealType }) {
  const { data: rows = [], isLoading, error, refetch } = useDealTransactions(dealType);
  const [search, setSearch] = useState('');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [period, setPeriod] = useState<PeriodKey>('all');

  const vendorOptions = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((r) => map.set(r.vendor_id, r.vendor_name || 'Unnamed Vendor'));
    return Array.from(map.entries());
  }, [rows]);

  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((r) => {
      if (r.category_id) map.set(r.category_id, r.category_name || 'Uncategorized');
    });
    return Array.from(map.entries());
  }, [rows]);

  const statusOptions = useMemo(() => [...new Set(rows.map((r) => r.deal_status))], [rows]);

  const filtered = useMemo(() => {
    const days = PERIODS[period].days;
    const cutoff = days ? LOADED_AT - days * 86400000 : null;
    const term = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (vendorFilter !== 'all' && r.vendor_id !== vendorFilter) return false;
      if (categoryFilter !== 'all' && r.category_id !== categoryFilter) return false;
      if (statusFilter !== 'all' && r.deal_status !== statusFilter) return false;
      if (cutoff && new Date(r.date).getTime() < cutoff) return false;
      if (
        term &&
        !(
          r.deal_title.toLowerCase().includes(term) ||
          (r.product_name || '').toLowerCase().includes(term)
        )
      )
        return false;
      return true;
    });
  }, [rows, vendorFilter, categoryFilter, statusFilter, period, search]);

  const stats = useMemo(() => {
    const totalValue = filtered.reduce((s, r) => s + Number(r.subtotal || 0), 0);
    const uniqueVendors = new Set(filtered.map((r) => r.vendor_id)).size;
    const uniqueDeals = new Set(filtered.map((r) => r.deal_id)).size;
    return { count: filtered.length, totalValue, uniqueVendors, uniqueDeals };
  }, [filtered]);

  return (
    <View>
      <View style={styles.statGrid}>
        <PaymentStatCard label="Total Transactions" value={stats.count} />
        <PaymentStatCard label="Total Value" value={formatNaira(stats.totalValue)} />
        <PaymentStatCard label="Deals Involved" value={stats.uniqueDeals} />
        <PaymentStatCard label="Unique Vendors" value={stats.uniqueVendors} />
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Transactions</Text>
        <Text style={styles.cardSubtitle}>
          Every real, paid participant for {dealType === 'group_buy' ? 'Group Buy' : 'Price Lock'}{' '}
          deals — shown regardless of payout eligibility, so you can track activity before a deal is
          ever marked completed.
        </Text>
        <SearchInput value={search} onChange={setSearch} placeholder="Search deal or product..." />
        <ChipRow
          value={vendorFilter}
          onChange={setVendorFilter}
          options={[
            { value: 'all', label: 'All vendors' },
            ...vendorOptions.map(([id, name]) => ({ value: id, label: name })),
          ]}
        />
        <ChipRow
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: 'all', label: 'All categories' },
            ...categoryOptions.map(([id, name]) => ({ value: id, label: name })),
          ]}
        />
        <ChipRow
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All statuses' },
            ...statusOptions.map((s) => ({ value: s, label: s })),
          ]}
        />
        <ChipRow<PeriodKey>
          value={period}
          onChange={setPeriod}
          options={Object.entries(PERIODS).map(([k, p]) => ({ value: k as PeriodKey, label: p.label }))}
        />
        <AdminErrorBox error={error} title="Unable to load transactions" onRetry={() => refetch()} />
        {isLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
        ) : !filtered.length ? (
          <Text style={styles.empty}>
            {rows.length ? 'No transactions match these filters.' : 'No transactions yet.'}
          </Text>
        ) : (
          <View>
            {filtered.map((r) => (
              <View key={r.id} style={styles.txRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.tdStrong} numberOfLines={1}>{r.deal_title}</Text>
                  <Text style={styles.meta}>
                    {r.product_name || '—'} · {r.vendor_name || 'Unnamed Vendor'}
                  </Text>
                  <Text style={styles.meta}>
                    {r.customer_name || '—'} · {r.quantity}× · {formatNaira(r.subtotal)} ·{' '}
                    {formatDate(r.date)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 3 }}>
                  <StatusPill label={r.deal_status} color={colors.textMuted} />
                  <StatusPill
                    label={PAYOUT_STATUS[r.payout_status].label}
                    color={PAYOUT_STATUS[r.payout_status].color}
                  />
                </View>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

// ─── Create deal settlement (CreateDealSettlementModal parity) ───

function CreateDealSettlementModal({
  visible,
  onClose,
  dealType,
  vendor,
}: {
  visible: boolean;
  onClose: () => void;
  dealType: DealType;
  vendor: DealLedgerRow | null;
}) {
  const [notes, setNotes] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const { show } = useToast();

  const preview = useDealSettlementPreview();
  const { createDealSettlement } = useDealSettlementMutations();

  // Mount-gated: fresh preview loads whenever the modal opens for a vendor.
  React.useEffect(() => {
    if (!vendor) return;
    preview
      .mutateAsync({ vendorId: vendor.vendor_id, dealType })
      .then((data) => setSelectedIds(new Set(data.participants.map((p) => p.id))))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendor?.vendor_id, dealType]);

  const data = preview.data;
  const toggle = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const selectedParticipants = (data?.participants || []).filter((p) => selectedIds.has(p.id));
  const selectedTotal = selectedParticipants.reduce((sum, p) => sum + p.vendor_payout, 0);
  const selectedCommission = selectedParticipants.reduce((sum, p) => sum + p.admin_fee, 0);
  const selectedGross = selectedParticipants.reduce((sum, p) => sum + p.subtotal, 0);
  const selectedVat = selectedParticipants.reduce((sum, p) => sum + p.vat, 0);
  const selectedDelivery = selectedParticipants.reduce((sum, p) => sum + p.delivery, 0);
  const selectedCustom = selectedParticipants.reduce((sum, p) => sum + p.custom_charges, 0);

  const handleCreate = async () => {
    if (!vendor || selectedIds.size === 0) return;
    try {
      await createDealSettlement.mutateAsync({
        vendorId: vendor.vendor_id,
        dealType,
        participantIds: Array.from(selectedIds),
        notes: notes || undefined,
      });
      onClose();
    } catch (e: any) {
      show('error', friendlyReconError(e));
    }
  };

  const dealLabel = dealType === 'group_buy' ? 'Group Buy' : 'Price Lock';

  return (
    <SheetModal visible={visible} onClose={onClose} title={`Pay Out ${vendor?.business_name || 'Vendor'}`}>
      <Text style={styles.meta}>
        Every completed, unsettled {dealLabel} participant for this vendor. Deselect any you don’t
        want in this batch.
      </Text>
      <AdminErrorBox error={preview.error} title="Could not load payout breakdown" />
      <AdminErrorBox error={createDealSettlement.error} title="Could not create settlement" />

      {preview.isPending && (
        <Text style={[styles.meta, { marginTop: spacing.sm }]}>Loading eligible participants…</Text>
      )}

      {data && data.participants.length === 0 && (
        <Text style={[styles.meta, { marginTop: spacing.sm }]}>
          No unsettled, completed participants for this vendor right now.
        </Text>
      )}

      {data && data.participants.length > 0 && (
        <View style={{ marginTop: spacing.sm }}>
          {data.participants.map((p) => (
            <Pressable key={p.id} style={styles.participantRow} onPress={() => toggle(p.id)}>
              <Ionicons
                name={selectedIds.has(p.id) ? 'checkbox' : 'square-outline'}
                size={16}
                color={colors.primary}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.td} numberOfLines={1}>{p.deal_title}</Text>
                <Text style={styles.meta}>
                  {p.quantity}× · {formatNaira(p.subtotal)} · comm {formatNaira(p.admin_fee)} · vat{' '}
                  {formatNaira(p.vat)} · del {formatNaira(p.delivery)} · custom{' '}
                  {formatNaira(p.custom_charges)}
                </Text>
              </View>
              <Text style={styles.tdStrong}>{formatNaira(p.vendor_payout)}</Text>
            </Pressable>
          ))}

          <View style={styles.previewBox}>
            <RowLine label="Selected participants" value={String(selectedIds.size)} />
            <RowLine label="Gross subtotal" value={formatNaira(selectedGross)} />
            <RowLine label="Platform commission" value={`-${formatNaira(selectedCommission)}`} />
            <RowLine label="Net vendor payout" value={formatNaira(selectedTotal)} strong />
            <Text style={[styles.meta, { marginTop: spacing.xs }]}>
              Collected from the buyer on top of the subtotal, retained entirely by the platform --
              not part of the vendor payout above:
            </Text>
            <RowLine label="VAT collected (remit to government)" value={formatNaira(selectedVat)} />
            <RowLine label="Delivery fee collected" value={formatNaira(selectedDelivery)} />
            <RowLine label="Custom charges collected" value={formatNaira(selectedCustom)} />
          </View>
        </View>
      )}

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
          {selectedIds.size === 0
            ? 'Select at least one participant to continue.'
            : `Ready: ${selectedIds.size} participant(s) · ${formatNaira(selectedTotal)} net payout.`}
        </Text>
        <Button title="Cancel" variant="outline" size="sm" fullWidth={false} onPress={onClose} />
        <Button
          title={createDealSettlement.isPending ? 'Creating…' : 'Create Settlement'}
          size="sm"
          fullWidth={false}
          disabled={selectedIds.size === 0 || createDealSettlement.isPending}
          onPress={handleCreate}
        />
      </View>
    </SheetModal>
  );
}

// ─── Deal settlement detail (DealSettlementDetailModal parity) ───

function DealSettlementDetailModal({
  settlement,
  onClose,
}: {
  settlement: Settlement | null;
  onClose: () => void;
}) {
  const dealType = settlement?.deal_type as DealType | undefined;
  const { data, isLoading } = useDealSettlementParticipants(settlement?.id, dealType);
  const { markDealSettlementPaid, cancelDealSettlement } = useDealSettlementMutations();
  const { show } = useToast();
  const [reference, setReference] = useState('');

  if (!settlement || !dealType) return null;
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
        {settlement.vendor_name} · {dealType === 'group_buy' ? 'Group Buy' : 'Price Lock'} payout
      </Text>

      <View style={styles.previewBox}>
        <RowLine label="Participants" value={String(settlement.participants_count ?? 0)} />
        <RowLine label="Gross subtotal" value={formatNaira(settlement.gross_sales)} />
        <RowLine label="Platform commission" value={`-${formatNaira(settlement.commission_total)}`} />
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
        <RowLine label="VAT collected (remit to government)" value={formatNaira(settlement.vat_total)} />
        <RowLine label="Delivery fee collected" value={formatNaira(settlement.delivery_fee_total)} />
        <RowLine label="Custom charges collected" value={formatNaira(settlement.custom_charges_total)} />
      </View>

      <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>Included participants</Text>
      {isLoading ? (
        <Text style={styles.meta}>Loading participants…</Text>
      ) : (
        <View>
          {(data || []).map((p: any) => (
            <View key={p.id} style={styles.orderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.td} numberOfLines={1}>{p.deal_title || '—'}</Text>
                <Text style={styles.meta}>
                  {formatDate(p.date)} · {p.quantity}× · fee {formatNaira(p.admin_fee ?? 0)} · vat{' '}
                  {formatNaira(p.vat ?? 0)} · del {formatNaira(p.delivery ?? 0)} · custom{' '}
                  {formatNaira(p.custom_charges ?? 0)}
                </Text>
              </View>
              <Text style={styles.tdStrong}>{formatNaira(p.vendor_payout ?? 0)}</Text>
            </View>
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
              disabled={cancelDealSettlement.isPending}
              onPress={async () => {
                try {
                  await cancelDealSettlement.mutateAsync({
                    id: settlement.id,
                    dealType,
                    reason: 'Cancelled by admin',
                  });
                  onClose();
                } catch (e: any) {
                  show('error', friendlyReconError(e));
                }
              }}
            />
            <Button
              title={markDealSettlementPaid.isPending ? 'Saving…' : 'Mark as Paid'}
              size="sm"
              fullWidth={false}
              disabled={!reference || markDealSettlementPaid.isPending}
              onPress={async () => {
                try {
                  await markDealSettlementPaid.mutateAsync({ id: settlement.id, dealType, reference });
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
  header: { padding: spacing.md, paddingBottom: 0 },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2, marginBottom: spacing.sm },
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
  pendingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  orderRow: {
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
