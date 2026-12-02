import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useMyRfqs } from '@/features/rfq/queries';
import type { RfqSummary } from '@/features/rfq/api';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { copyText } from '@/utils/clipboard';
import { useToast } from '@/components/Toast';
import { colors, radius, shadows, spacing, typography } from '@/theme';

// Web parity: views/sme/RFQ.tsx — "Request for Quotes" header + New RFQ
// button + RFQTemplateDownload card + RFQTable (status filter tabs, RFQ
// rows, View/Compare action → the detail dialog). On mobile the detail
// dialog is the existing /rfq/[id] screen (bid matrix + award flow),
// and template downloads become a preview sheet + CSV share.

/* ------------------------------------------------------------------ */
/* RFQTemplateDownload — web parity (components/rfq/RFQTemplateDownload)*/
/* ------------------------------------------------------------------ */

const TEMPLATE_HEADERS = [
  'S/N', 'Item Description', 'Category', 'Specification', 'Quantity',
  'Unit', 'Target Unit Price (NGN)', 'Required By', 'Delivery Location', 'Notes',
];

const SAMPLE_ROWS = [
  ['1', 'Portland Cement Grade 43', 'Construction', '50kg bag, OPC', '500', 'bags', '6500', '2026-06-15', 'Lagos, Lekki Phase 1', 'Site delivery before 9am'],
  ['2', 'Reinforcement Steel Rebar', 'Construction', 'Y16, BS 4449 Grade 460', '2', 'tons', '1250000', '2026-06-20', 'Abuja, Gwarinpa', 'Cut to 12m lengths'],
  ['3', 'PVC Pipes Pressure Class', 'Polymers', '4 inch, Class D, 6m', '100', 'pcs', '8500', '2026-06-25', 'Port Harcourt, GRA', 'Include couplings'],
];

function TemplateCard() {
  const [previewOpen, setPreviewOpen] = useState(false);

  const shareTemplate = async () => {
    const csv = [
      TEMPLATE_HEADERS.join(','),
      ...SAMPLE_ROWS.map((r) => r.map((c) => `"${c}"`).join(',')),
    ].join('\n');
    try {
      await Share.share({ message: csv, title: 'shieldvase-rfq-template.csv' });
    } catch {
      /* dismissed */
    }
  };

  return (
    <View style={styles.templateCard}>
      <View style={styles.templateHead}>
        <Ionicons name="download-outline" size={16} color={colors.primary} style={{ marginTop: 1 }} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.templateTitle}>RFQ Document Template</Text>
          <Text style={styles.templateSub}>
            Download our sample RFQ document, edit it with your specifications, then upload it back here.
          </Text>
        </View>
      </View>
      <View style={styles.templateBtns}>
        <Pressable style={styles.templateBtn} onPress={() => setPreviewOpen(true)}>
          <Ionicons name="eye-outline" size={13} color={colors.text} />
          <Text style={styles.templateBtnText}>Preview</Text>
        </Pressable>
        <Pressable style={styles.templateBtn} onPress={shareTemplate}>
          <Ionicons name="share-social-outline" size={13} color={colors.text} />
          <Text style={styles.templateBtnText}>Get Template</Text>
        </Pressable>
      </View>

      {/* Preview sheet — web parity: the template preview dialog */}
      <Modal visible={previewOpen} transparent animationType="slide" onRequestClose={() => setPreviewOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setPreviewOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>RFQ Document Template — Preview</Text>
            <Text style={styles.sheetSub}>
              Sample structure with 3 example rows. Replace with your items, then upload the saved file.
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.tableBox}>
                <View style={[styles.tableRow, styles.tableHead]}>
                  {TEMPLATE_HEADERS.map((h) => (
                    <Text key={h} style={[styles.tableCell, styles.tableCellHead]}>{h}</Text>
                  ))}
                </View>
                {SAMPLE_ROWS.map((row, i) => (
                  <View key={i} style={styles.tableRow}>
                    {row.map((cell, j) => (
                      <Text key={j} style={styles.tableCell}>{cell}</Text>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
            <Pressable style={styles.primaryBtnSm} onPress={() => setPreviewOpen(false)}>
              <Text style={styles.primaryBtnSmText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* RFQTable — web parity (components/sme/rfq/RFQTable.tsx)             */
/* ------------------------------------------------------------------ */

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'open', label: 'Bidding' },
  { value: 'reviewing', label: 'Reviewing' },
  { value: 'awarded', label: 'Awarded' },
];

const STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
  pending: { bg: '#F1F3F5', fg: '#495057' },
  draft: { bg: '#F1F3F5', fg: '#495057' },
  submitted: { bg: '#DBEAFE', fg: '#1E40AF' },
  open: { bg: '#DCFCE7', fg: '#166534' },
  reviewing: { bg: '#FEF9C3', fg: '#854D0E' },
  awarded: { bg: '#F3E8FF', fg: '#6B21A8' },
  closed: { bg: '#FEE2E2', fg: '#991B1B' },
  cancelled: { bg: '#FEE2E2', fg: '#991B1B' },
};

const fmtRfqDate = (iso: string) => {
  const d = new Date(iso);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${months[d.getMonth()]} ${pad(d.getDate())}, ${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function RfqCard({ rfq, onView, onShare }: { rfq: RfqSummary; onView: () => void; onShare?: () => void }) {
  const itemCount = rfq.items.length;
  const firstName = itemCount > 0 ? rfq.items[0].product_name : (rfq.title || 'N/A');
  const productDetails =
    itemCount > 1 ? `${firstName} + ${itemCount - 1} more item${itemCount - 1 !== 1 ? 's' : ''}` : firstName;
  const sc = STATUS_COLORS[rfq.status.toLowerCase()] ?? STATUS_COLORS.draft;

  return (
    <View style={styles.rfqCard}>
      <View style={styles.rfqTopRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.fieldLabel}>RFQ ID</Text>
          <Text style={styles.rfqNumber} numberOfLines={1}>{rfq.rfq_number}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: sc.bg }]}>
          <Text style={[styles.statusBadgeText, { color: sc.fg }]}>{rfq.status}</Text>
        </View>
      </View>

      <View>
        <Text style={styles.fieldLabel}>Product Details</Text>
        <Text style={styles.rfqValue} numberOfLines={2}>{productDetails}</Text>
      </View>

      <View style={styles.rfqMetaRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>Date</Text>
          <Text style={styles.rfqMeta}>{fmtRfqDate(rfq.created_at)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>Quotes Received</Text>
          <View style={styles.quotesRow}>
            <Ionicons name="chatbox-outline" size={12} color={colors.textMuted} />
            <Text style={styles.rfqMeta}>
              {rfq.response_count} quote{rfq.response_count !== 1 ? 's' : ''}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.rfqActions}>
        <Pressable style={styles.viewBtn} onPress={onView}>
          <Ionicons name="eye-outline" size={13} color={colors.text} />
          <Text style={styles.viewBtnText}>{rfq.response_count > 0 ? 'Compare Quotes' : 'View'}</Text>
        </Pressable>
        {onShare && (
          <Pressable style={styles.shareBtn} onPress={onShare} hitSlop={4}>
            <Ionicons name="share-social-outline" size={15} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

export function SmeRfqScreen() {
  const router = useRouter();
  const { show } = useToast();
  const { user } = useAuth();
  const rfqs = useMyRfqs(user?.id);
  const [statusFilter, setStatusFilter] = useState('all');
  const siteUrl = process.env.EXPO_PUBLIC_SITE_URL ?? 'https://shieldvase.io';

  const list = useMemo(() => rfqs.data ?? [], [rfqs.data]);
  const filtered = useMemo(
    () => (statusFilter === 'all' ? list : list.filter((r) => r.status === statusFilter)),
    [list, statusFilter],
  );
  const countFor = (v: string) => list.filter((r) => r.status === v).length;

  const shareRfq = async (rfq: RfqSummary) => {
    const ok = await copyText(`${siteUrl}/quote/${rfq.slug}`);
    show(ok ? 'success' : 'error', ok ? 'Share link copied' : 'Could not copy the link');
  };

  return (
    <View style={styles.screen}>
      {/* Header — web parity */}
      <View style={styles.header}>
        <Text style={styles.title}>Request for Quotes</Text>
        <Text style={styles.subtitle}>Submit and manage your RFQs from multiple suppliers</Text>
        <Pressable style={styles.newRfqBtn} onPress={() => router.push('/rfq' as any)}>
          <Ionicons name="document-outline" size={15} color={colors.textOnPrimary} />
          <Text style={styles.newRfqBtnText}>New RFQ</Text>
        </Pressable>
      </View>

      <TemplateCard />

      {/* Status filter tabs — web TabsList parity */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {STATUS_FILTERS.map((f) => {
          const on = statusFilter === f.value;
          const count = f.value === 'all' ? null : countFor(f.value);
          return (
            <Pressable
              key={f.value}
              onPress={() => setStatusFilter(f.value)}
              style={[styles.filterTab, on && styles.filterTabActive]}
            >
              <Text style={[styles.filterTabText, on && styles.filterTabTextActive]}>
                {f.label}{count !== null ? ` (${count})` : ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {rfqs.isLoading ? (
        <LoadingState label="Loading RFQs…" />
      ) : rfqs.isError ? (
        <ErrorState onRetry={() => rfqs.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          title="No RFQs found"
          hint="Create your first RFQ to get started as an SME (Contractor)."
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ paddingBottom: spacing['2xl'] }}
          refreshing={rfqs.isRefetching}
          onRefresh={() => rfqs.refetch()}
          renderItem={({ item }) => (
            <RfqCard
              rfq={item}
              onView={() => router.push(`/rfq/${item.id}` as any)}
              onShare={item.slug ? () => shareRfq(item) : undefined}
            />
          )}
          ListEmptyComponent={
            <Text style={styles.emptyFilter}>No RFQs match this filter.</Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  header: { marginBottom: spacing.md },
  title: { ...typography.h1, fontSize: 22, color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  newRfqBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 10,
    marginTop: spacing.sm,
  },
  newRfqBtnText: { ...typography.bodyStrong, color: colors.textOnPrimary },
  templateCard: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  templateHead: { flexDirection: 'row', gap: spacing.sm },
  templateTitle: { ...typography.bodyStrong, fontSize: 14, color: colors.text },
  templateSub: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  templateBtns: { flexDirection: 'row', gap: spacing.sm },
  templateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    backgroundColor: colors.surface,
  },
  templateBtnText: { ...typography.captionStrong, color: colors.text },
  filters: { gap: spacing.sm, paddingBottom: spacing.md },
  filterTab: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterTabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterTabText: { ...typography.caption, color: colors.textMuted },
  filterTabTextActive: { color: colors.textOnPrimary, fontWeight: '600' },
  rfqCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.sm,
    ...shadows.card,
  },
  rfqTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  rfqNumber: { ...typography.bodyStrong, color: colors.text },
  fieldLabel: { ...typography.micro, color: colors.textMuted, marginBottom: 2 },
  rfqValue: { ...typography.body, fontSize: 14, color: colors.text },
  rfqMetaRow: { flexDirection: 'row', gap: spacing.md },
  rfqMeta: { ...typography.body, fontSize: 13, color: colors.text },
  quotesRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusBadge: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 },
  statusBadgeText: { ...typography.micro, fontWeight: '600' },
  rfqActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  viewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: 8,
  },
  viewBtnText: { ...typography.captionStrong, color: colors.text },
  shareBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: 8,
  },
  emptyFilter: { ...typography.body, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing['3xl'] },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: spacing.lg,
    paddingBottom: spacing['2xl'],
    maxHeight: '85%',
  },
  sheetHandle: {
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  sheetTitle: { ...typography.h3, color: colors.text },
  sheetSub: { ...typography.caption, color: colors.textMuted, marginTop: 4, marginBottom: spacing.md },
  tableBox: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, overflow: 'hidden' },
  tableRow: { flexDirection: 'row' },
  tableHead: { backgroundColor: colors.background },
  tableCell: {
    ...typography.micro,
    color: colors.text,
    width: 110,
    padding: spacing.sm,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.border,
  },
  tableCellHead: { fontWeight: '700', color: colors.textMuted },
  primaryBtnSm: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: spacing.md,
  },
  primaryBtnSmText: { ...typography.bodyStrong, color: colors.textOnPrimary },
});
