import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  useChargeReconciliation,
  useCustomChargeBreakdown,
  useRemittances,
  useRecordRemittance,
  useRealtimeTable,
  type Remittance,
} from '@/features/admin/queries';
import {
  AdminErrorBox,
  ChipRow,
  exportCsvFile,
  friendlyReconError,
  PaymentStatCard,
  RowLine,
  SheetModal,
  StatusPill,
} from '@/features/admin/payments';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

type PeriodKey = '30d' | '90d' | '12m' | 'all';

const PERIODS: Record<PeriodKey, { label: string; days: number | null }> = {
  '30d': { label: 'Last 30 days', days: 30 },
  '90d': { label: 'Last 90 days', days: 90 },
  '12m': { label: 'Last 12 months', days: 365 },
  all: { label: 'All time', days: null },
};

const CHANNEL_LABEL: Record<string, string> = {
  standard: 'Standard orders',
  rfq: 'RFQ orders',
  group_buy: 'Group Buy deals',
  price_lock: 'Price Lock deals',
};

const CHANNEL_ORDER = ['standard', 'rfq', 'group_buy', 'price_lock'];

const LOADED_AT = Date.now();

const CHARGE_TYPE_LABEL: Record<Remittance['charge_type'], string> = {
  vat: 'VAT',
  delivery: 'Delivery',
  custom: 'Custom',
  admin_fee: 'Admin Fee',
  other: 'Other',
};

// Web parity: views/admin/payments/ChargeReconciliationPage.tsx — KPI row,
// revenue-by-channel table, custom charge detail, and the remittance ledger
// with collected/remitted/outstanding balances.
export default function ChargesScreen() {
  const { show } = useToast();
  const [period, setPeriod] = useState<PeriodKey>('90d');
  const [remitOpen, setRemitOpen] = useState(false);

  const range = useMemo(() => {
    const days = PERIODS[period].days;
    const to = new Date(LOADED_AT);
    const from = days ? new Date(LOADED_AT - days * 86400000) : null;
    return { from: from?.toISOString() ?? null, to: to.toISOString() };
  }, [period]);

  const { data: channels = [], isLoading, error, refetch } = useChargeReconciliation(range.from, range.to);
  const { data: customRows = [] } = useCustomChargeBreakdown(range.from, range.to);
  // Lifetime totals drive the outstanding-remittance balance — the period
  // filter is a reporting lens, not a payout window.
  const { data: lifetimeChannels = [] } = useChargeReconciliation(null, null);
  const { data: remittances = [] } = useRemittances();

  useRealtimeTable(
    'orders',
    [['admin-charge-reconciliation'], ['admin-custom-charge-breakdown']],
    'charges-orders',
  );
  useRealtimeTable('platform_remittances', [['admin-remittances']], 'charges-remittances');

  const totals = useMemo(() => {
    const sum = (key: string) => channels.reduce((s: number, r: any) => s + Number(r[key] || 0), 0);
    return {
      adminFee: sum('admin_fee'),
      vat: sum('vat'),
      delivery: sum('delivery'),
      custom: sum('custom_charges'),
      gross: sum('gross'),
      payout: sum('vendor_payout'),
      transactions: sum('transactions'),
    };
  }, [channels]);

  const lifetime = useMemo(() => {
    const sum = (key: string) => lifetimeChannels.reduce((s: number, r: any) => s + Number(r[key] || 0), 0);
    return {
      adminFee: sum('admin_fee'),
      vat: sum('vat'),
      delivery: sum('delivery'),
      custom: sum('custom_charges'),
    };
  }, [lifetimeChannels]);

  const remitted = useMemo(() => {
    const byType: Record<string, number> = {};
    for (const r of remittances) {
      byType[r.charge_type] = (byType[r.charge_type] || 0) + Number(r.amount || 0);
    }
    return byType;
  }, [remittances]);

  const collected: Record<Remittance['charge_type'], number> = {
    vat: lifetime.vat,
    delivery: lifetime.delivery,
    custom: lifetime.custom,
    admin_fee: lifetime.adminFee,
    other: 0,
  };
  const outstanding: Record<Remittance['charge_type'], number> = {
    vat: Math.max(collected.vat - (remitted.vat || 0), 0),
    delivery: Math.max(collected.delivery - (remitted.delivery || 0), 0),
    custom: Math.max(collected.custom - (remitted.custom || 0), 0),
    admin_fee: Math.max(collected.admin_fee - (remitted.admin_fee || 0), 0),
    other: Math.max(0 - (remitted.other || 0), 0),
  };

  const orderedChannels = useMemo(
    () => [...channels].sort((a, b) => CHANNEL_ORDER.indexOf(a.channel) - CHANNEL_ORDER.indexOf(b.channel)),
    [channels],
  );

  const handleExport = async () => {
    if (!orderedChannels.length) return show('info', 'Nothing to export');
    try {
      await exportCsvFile(
        orderedChannels.map((r) => ({
          channel: CHANNEL_LABEL[r.channel] || r.channel,
          transactions: r.transactions,
          gross_sales: r.gross,
          admin_fee: r.admin_fee,
          vat: r.vat,
          delivery: r.delivery,
          custom_charges: r.custom_charges,
          vendor_payout: r.vendor_payout,
        })),
        `charge_reconciliation_${period}`,
        'Export charge reconciliation',
      );
      show('success', 'Charge reconciliation exported');
    } catch (e: any) {
      show('error', e?.message || 'Export failed');
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Charges & Remittances' }} />
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Charges &amp; Remittances</Text>
          <Text style={styles.subtitle}>
            Platform revenue from order charges, deal charges and RFQ — and what has been remitted
            onward (VAT to government, delivery to partners).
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
      <ChipRow<PeriodKey>
        value={period}
        onChange={setPeriod}
        options={Object.entries(PERIODS).map(([k, p]) => ({ value: k as PeriodKey, label: p.label }))}
      />

      {error ? (
        <AdminErrorBox
          error={error}
          title="Unable to load charge reconciliation"
          onRetry={() => refetch()}
        />
      ) : (
        <View>
          <View style={styles.statGrid}>
            <PaymentStatCard
              label={`Admin Fee (${PERIODS[period].label})`}
              value={formatNaira(totals.adminFee)}
              hint="Platform commission"
              tone={colors.success}
            />
            <PaymentStatCard
              label="VAT Collected"
              value={formatNaira(totals.vat)}
              hint="Held for remittance"
            />
            <PaymentStatCard
              label="Delivery Collected"
              value={formatNaira(totals.delivery)}
              hint="Delivery charges"
            />
            <PaymentStatCard
              label="Custom Charges"
              value={formatNaira(totals.custom)}
              hint="Charge rules applied"
            />
            <PaymentStatCard
              label="VAT Remitted"
              value={formatNaira(remitted.vat || 0)}
              hint="Paid to government (lifetime)"
              tone={colors.success}
            />
            <PaymentStatCard
              label="VAT Outstanding"
              value={formatNaira(outstanding.vat)}
              hint="Collected, not yet remitted"
              tone={outstanding.vat ? colors.warning : colors.success}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Revenue by channel</Text>
            <Text style={styles.cardSubtitle}>
              Where each charge came from — standard orders, RFQ-awarded orders, Group Buy and Price
              Lock deals.
            </Text>
            {isLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
            ) : (
              <View style={{ marginTop: spacing.sm }}>
                {orderedChannels.map((r) => (
                  <View key={r.channel} style={styles.channelRow}>
                    <View style={styles.channelHeader}>
                      <Text style={styles.channelName}>{CHANNEL_LABEL[r.channel] || r.channel}</Text>
                      <Text style={styles.channelTx}>{r.transactions} transactions</Text>
                    </View>
                    <RowLine label="Gross sales" value={formatNaira(r.gross)} strong />
                    <RowLine label="Admin fee" value={formatNaira(r.admin_fee)} />
                    <RowLine label="VAT" value={formatNaira(r.vat)} />
                    <RowLine label="Delivery" value={formatNaira(r.delivery)} />
                    <RowLine label="Custom charges" value={formatNaira(r.custom_charges)} />
                    <RowLine
                      label="Vendor payout"
                      value={formatNaira(r.vendor_payout)}
                      strong
                    />
                  </View>
                ))}
                <View style={styles.totalRow}>
                  <Text style={styles.channelName}>Total</Text>
                  <RowLine label="Transactions" value={String(totals.transactions)} strong />
                  <RowLine label="Gross" value={formatNaira(totals.gross)} strong />
                  <RowLine label="Admin fee" value={formatNaira(totals.adminFee)} strong />
                  <RowLine label="VAT" value={formatNaira(totals.vat)} strong />
                  <RowLine label="Delivery" value={formatNaira(totals.delivery)} strong />
                  <RowLine label="Custom" value={formatNaira(totals.custom)} strong />
                  <RowLine label="Vendor payout" value={formatNaira(totals.payout)} strong />
                </View>
              </View>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Custom charge detail</Text>
            <Text style={styles.cardSubtitle}>
              Each named charge rule’s earnings in this period — mirrors the rules managed under
              Settings → Order Charges.
            </Text>
            {customRows.length === 0 ? (
              <Text style={styles.empty}>No custom charges applied in this period.</Text>
            ) : (
              <View style={{ marginTop: spacing.sm }}>
                {customRows.map((r, i) => (
                  <View key={`${r.charge_label}-${r.channel}-${i}`} style={styles.customRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.td}>{r.charge_label}</Text>
                      <Text style={styles.meta}>{r.times_charged}× charged</Text>
                    </View>
                    <StatusPill
                      label={CHANNEL_LABEL[r.channel] || r.channel}
                      color={colors.info}
                    />
                    <Text style={styles.customAmount}>{formatNaira(r.total_amount)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Remittances</Text>
                <Text style={styles.cardSubtitle}>
                  Collected charges paid onward — VAT to government, delivery fees to logistics
                  partners.
                </Text>
              </View>
              <Button
                title="Record"
                size="sm"
                fullWidth={false}
                icon={<Ionicons name="add" size={14} color={colors.textOnPrimary} />}
                onPress={() => setRemitOpen(true)}
              />
            </View>

            <View style={styles.balanceGrid}>
              {(['vat', 'delivery', 'custom', 'admin_fee'] as const).map((t) => (
                <View key={t} style={styles.balanceCell}>
                  <Text style={styles.balanceLabel}>
                    {t === 'admin_fee' ? 'Admin Fee' : t.toUpperCase()}
                  </Text>
                  <Text style={styles.meta}>Collected {formatNaira(collected[t])}</Text>
                  <Text style={styles.meta}>Remitted {formatNaira(remitted[t] || 0)}</Text>
                  <Text
                    style={[
                      styles.balanceOutstanding,
                      { color: outstanding[t] ? colors.warning : colors.success },
                    ]}
                  >
                    Outstanding {formatNaira(outstanding[t])}
                  </Text>
                </View>
              ))}
            </View>

            {remittances.length === 0 ? (
              <Text style={styles.empty}>No remittances recorded yet.</Text>
            ) : (
              <View style={{ marginTop: spacing.sm }}>
                {remittances.map((r) => (
                  <View key={r.id} style={styles.remitRow}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                        <StatusPill label={r.charge_type.toUpperCase()} color={colors.info} />
                        <Text style={styles.td} numberOfLines={1}>
                          {r.recipient || '—'}
                        </Text>
                      </View>
                      <Text style={styles.meta}>
                        {new Date(r.remitted_at).toLocaleDateString()}
                        {r.period_start && r.period_end
                          ? ` · ${new Date(r.period_start).toLocaleDateString()} – ${new Date(r.period_end).toLocaleDateString()}`
                          : ''}
                        {r.reference ? ` · ${r.reference}` : ''}
                      </Text>
                    </View>
                    <Text style={styles.customAmount}>{formatNaira(r.amount)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      )}

      {remitOpen && (
        <RecordRemittanceModal
          visible
          onClose={() => setRemitOpen(false)}
          outstanding={outstanding}
        />
      )}
    </ScrollView>
  );
}

// Web parity: components/admin/payments/charges/RecordRemittanceModal.tsx
function RecordRemittanceModal({
  visible,
  onClose,
  outstanding,
}: {
  visible: boolean;
  onClose: () => void;
  outstanding: Record<Remittance['charge_type'], number>;
}) {
  const { show } = useToast();
  const record = useRecordRemittance();
  const [chargeType, setChargeType] = useState<Remittance['charge_type']>('vat');
  const [amount, setAmount] = useState('');
  const [recipient, setRecipient] = useState('');
  const [reference, setReference] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [notes, setNotes] = useState('');

  const submit = async () => {
    try {
      await record.mutateAsync({
        charge_type: chargeType,
        amount: Number(amount),
        recipient: recipient || undefined,
        reference: reference || undefined,
        period_start: periodStart || undefined,
        period_end: periodEnd || undefined,
        notes: notes || undefined,
      });
      show('success', 'Remittance recorded');
      onClose();
    } catch (e: any) {
      show('error', friendlyReconError(e));
    }
  };

  return (
    <SheetModal visible={visible} onClose={onClose} title="Record Remittance">
      <Text style={styles.meta}>
        Log a payment made onward — e.g. VAT to FIRS or delivery fees to a logistics partner.
      </Text>
      <Text style={[styles.fieldLabel, { marginTop: spacing.sm }]}>Charge type</Text>
      <ChipRow<Remittance['charge_type']>
        value={chargeType}
        onChange={setChargeType}
        options={(['vat', 'delivery', 'custom', 'admin_fee', 'other'] as const).map((t) => ({
          value: t,
          label: CHARGE_TYPE_LABEL[t],
        }))}
      />
      {outstanding[chargeType] > 0 && (
        <Text style={styles.meta}>
          Outstanding {CHARGE_TYPE_LABEL[chargeType]} balance: {formatNaira(outstanding[chargeType])}
        </Text>
      )}
      <Text style={styles.fieldLabel}>Amount (₦)</Text>
      <TextInput
        style={styles.input}
        value={amount}
        onChangeText={setAmount}
        keyboardType="numeric"
        placeholder="0.00"
        placeholderTextColor={colors.textFaint}
      />
      <Text style={[styles.fieldLabel, { marginTop: spacing.sm }]}>Recipient</Text>
      <TextInput
        style={styles.input}
        value={recipient}
        onChangeText={setRecipient}
        placeholder="e.g. FIRS, Kwara Logistics"
        placeholderTextColor={colors.textFaint}
      />
      <Text style={[styles.fieldLabel, { marginTop: spacing.sm }]}>Reference</Text>
      <TextInput
        style={styles.input}
        value={reference}
        onChangeText={setReference}
        placeholder="Bank transfer reference"
        placeholderTextColor={colors.textFaint}
      />
      <Text style={[styles.fieldLabel, { marginTop: spacing.sm }]}>Period start (optional)</Text>
      <TextInput
        style={styles.input}
        value={periodStart}
        onChangeText={setPeriodStart}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={colors.textFaint}
      />
      <Text style={[styles.fieldLabel, { marginTop: spacing.sm }]}>Period end (optional)</Text>
      <TextInput
        style={styles.input}
        value={periodEnd}
        onChangeText={setPeriodEnd}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={colors.textFaint}
      />
      <Text style={[styles.fieldLabel, { marginTop: spacing.sm }]}>Notes (optional)</Text>
      <TextInput
        style={styles.input}
        value={notes}
        onChangeText={setNotes}
        placeholderTextColor={colors.textFaint}
      />
      <View style={styles.modalActions}>
        <Button title="Cancel" variant="outline" size="sm" fullWidth={false} onPress={onClose} />
        <Button
          title={record.isPending ? 'Saving…' : 'Record Remittance'}
          size="sm"
          fullWidth={false}
          disabled={!amount || Number(amount) <= 0 || record.isPending}
          onPress={submit}
        />
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  cardTitle: { ...typography.h3, color: colors.text },
  cardSubtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  channelRow: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  channelHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.xs },
  channelName: { ...typography.bodyStrong, color: colors.text },
  channelTx: { ...typography.caption, color: colors.textMuted },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: colors.borderStrong,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  td: { ...typography.caption, color: colors.text },
  meta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  customAmount: { ...typography.captionStrong, color: colors.text },
  balanceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  balanceCell: {
    flexGrow: 1,
    flexBasis: '45%',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  balanceLabel: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4 },
  balanceOutstanding: { ...typography.captionStrong, marginTop: 2 },
  remitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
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
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
  empty: { ...typography.body, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
});
