import { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { copyText } from '@/utils/clipboard';

import { supabase } from '@/api/supabase';
import { useAuth } from '@/features/auth/AuthContext';
import {
  useProjectIntroductions,
  useReferralClicks,
  useReferredOrders,
  useRewardRules,
  useRewardWallets,
  useSmeRefCode,
  useSmeRewardsLedger,
} from '@/features/rewards/queries';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { EmptyState } from '@/components/States';
import { ScreenColumn } from '@/components/Responsive';
import { useToast } from '@/components/Toast';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { formatNaira } from '@/utils/money';
import { env } from '@/config/env';

// Mirrors web /sme/rewards (views/sme/Rewards.tsx): six tabs — Overview
// (totals), My Wallet (credit kinds), Refer & Earn (link + Construction
// Champions project introductions), Referral Activity (pipeline stages),
// History (reward ledger), Redeem Benefits.

type Tab = 'overview' | 'wallet' | 'refer' | 'activity' | 'history' | 'redeem';

const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'wallet', label: 'My Wallet' },
  { key: 'refer', label: 'Refer & Earn' },
  { key: 'activity', label: 'Referral Activity' },
  { key: 'history', label: 'History' },
  { key: 'redeem', label: 'Redeem Benefits' },
];

const CREDIT_KINDS = ['transaction_credit', 'delivery_credit', 'discount_credit'];

const kindTotal = (wallets: any[], k: string, col: string) =>
  wallets
    .filter((w) => w.reward_kind === k)
    .reduce((s, w) => s + Number(w[col] ?? 0), 0);

const stages = (o: any) => [
  { label: 'Link visited', done: true },
  { label: 'Registered', done: true },
  { label: 'Order placed', done: true },
  { label: 'Payment verified', done: o.payment_status === 'paid' },
  { label: 'Delivered', done: o.status === 'delivered' },
  { label: 'Reward released', done: false },
];

export default function SmeRewardsScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const qc = useQueryClient();
  const { show } = useToast();
  const [tab, setTab] = useState<Tab>('overview');

  const code = useSmeRefCode(userId);
  const rules = useRewardRules();
  const wallets = useRewardWallets(userId);
  const rewards = useSmeRewardsLedger(userId);
  const clicks = useReferralClicks(code.data?.code);
  const refOrders = useReferredOrders(code.data?.code);
  const projects = useProjectIntroductions(userId);

  const walletRows = useMemo(() => (wallets.data ?? []) as any[], [wallets.data]);
  const rewardRows = useMemo(() => (rewards.data ?? []) as any[], [rewards.data]);
  const ruleRows = useMemo(() => (rules.data ?? []) as any[], [rules.data]);

  const totals = useMemo(
    () => ({
      available: CREDIT_KINDS.reduce((s, k) => s + kindTotal(walletRows, k, 'available'), 0),
      pending: rewardRows.filter((r) => r.status === 'pending').reduce((s, r) => s + Number(r.reward_amount), 0),
      earned: rewardRows.filter((r) => r.status === 'earned').reduce((s, r) => s + Number(r.reward_amount), 0),
      redeemed: rewardRows.filter((r) => r.status === 'redeemed' || r.status === 'paid').reduce((s, r) => s + Number(r.reward_amount), 0),
      dead: rewardRows.filter((r) => ['reversed', 'expired', 'cancelled'].includes(r.status)).reduce((s, r) => s + Number(r.reward_amount), 0),
      points: walletRows.reduce((s, w) => s + Number(w.points_balance ?? 0), 0),
    }),
    [walletRows, rewardRows],
  );

  const pointsRate = rewardRows.find((r) => r.conversion_rate)?.conversion_rate;
  const buyerRule = ruleRows.find((r) => r.programme_type === 'buyer_referral' && r.beneficiary_role === 'referrer');
  const refereeRule = ruleRows.find((r) => r.programme_type === 'buyer_referral' && r.beneficiary_role === 'referred_buyer');
  const projRule = ruleRows.find((r) => r.programme_type === 'project_introducer');

  const refLink = code.data?.ref_code
    ? `${env.siteUrl}/v/${code.data.ref_code}`
    : code.data?.code
      ? `${env.siteUrl}/?ref=${code.data.code}`
      : null;

  const [projOpen, setProjOpen] = useState(false);
  const [proj, setProj] = useState({
    location: '',
    project_type: '',
    material_requirements: '',
    estimated_budget: '',
    expected_timeline: '',
    contact_method: '',
    buyer_consented: false,
  });

  const submitProj = useMutation({
    mutationFn: async () => {
      if (!proj.location || !proj.material_requirements || !proj.buyer_consented)
        throw new Error('Location, materials and buyer consent are required');
      const { error } = await (supabase.from as any)('project_introductions').insert({
        ...proj,
        introducer_user_id: userId,
        estimated_budget: proj.estimated_budget ? Number(proj.estimated_budget) : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sme-projects'] });
      setProjOpen(false);
      setProj({ location: '', project_type: '', material_requirements: '', estimated_budget: '', expected_timeline: '', contact_method: '', buyer_consented: false });
      show('success', 'Project submitted — our sourcing team will review');
    },
    onError: (e: any) => show('error', e?.message ?? 'Could not submit project'),
  });

  const copyCode = async (text: string) => {
    await copyText(text);
    show('success', 'Copied');
  };

  const shareLink = () => {
    if (refLink) Share.share({ message: `Shop on ShieldVase — my referral link: ${refLink}` });
  };

  if (!session) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ title: 'Rewards' }} />
        <EmptyState title="Sign in required" hint="Sign in to view your rewards." />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Rewards, Referrals & Benefits' }} />
      <View style={styles.titleRow}>
        <Ionicons name="gift-outline" size={22} color={colors.text} />
        <Text style={styles.pageTitle}>Rewards, Referrals & Benefits</Text>
      </View>
      {/* Tab chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {TABS.map((t) => (
          <Pressable
            key={t.key}
            onPress={() => setTab(t.key)}
            style={[styles.tabChip, tab === t.key && styles.tabChipActive]}
          >
            <Text style={[styles.tabChipText, tab === t.key && styles.tabChipTextActive]}>{t.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.content}>
        <ScreenColumn>
          {tab === 'overview' && (
            <>
              <View style={styles.statsGrid}>
                {[
                  ['Available', totals.available],
                  ['Pending', totals.pending],
                  ['Earned', totals.earned],
                  ['Redeemed', totals.redeemed],
                  ['Expired/Reversed', totals.dead],
                ].map(([label, v]) => (
                  <View key={label as string} style={styles.statCard}>
                    <Text style={styles.statLabel}>{label}</Text>
                    <Text style={styles.statValue}>{formatNaira(Number(v))}</Text>
                  </View>
                ))}
              </View>
              {totals.points > 0 && (
                <Text style={styles.pointsNote}>
                  {totals.points} points{pointsRate ? ` (1pt = ${formatNaira(Number(pointsRate))})` : ''}
                </Text>
              )}
            </>
          )}

          {tab === 'wallet' && (
            <>
              <View style={styles.statsGrid}>
                {CREDIT_KINDS.map((k) => (
                  <View key={k} style={styles.statCard}>
                    <Text style={styles.statLabel}>{k.replace(/_/g, ' ')}</Text>
                    <Text style={styles.statValue}>{formatNaira(kindTotal(walletRows, k, 'available'))}</Text>
                    <Text style={styles.statHint}>pending {formatNaira(kindTotal(walletRows, k, 'pending'))}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.footnote}>
                Transaction credits reduce order charges; delivery credits reduce delivery fees
                only; discount credits apply per rule.
              </Text>
            </>
          )}

          {tab === 'refer' && (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Your referral link</Text>
                <View style={styles.linkRow}>
                  <Text numberOfLines={1} style={styles.linkText}>
                    {refLink ?? '…'}
                  </Text>
                  {!!code.data?.ref_code && (
                    <Pressable onPress={() => copyCode(code.data.ref_code)} style={styles.smallBtn}>
                      <Ionicons name="copy-outline" size={13} color={colors.primary} />
                      <Text style={styles.smallBtnText}>Copy code</Text>
                    </Pressable>
                  )}
                  {!!refLink && (
                    <Pressable onPress={shareLink} style={styles.smallBtn}>
                      <Ionicons name="share-social-outline" size={13} color={colors.primary} />
                      <Text style={styles.smallBtnText}>Share</Text>
                    </Pressable>
                  )}
                </View>
                <Text style={styles.footnote}>
                  Buyer referral: {buyerRule?.fixed_amount ? formatNaira(buyerRule.fixed_amount) : 'configured'}{' '}
                  for you + {refereeRule?.fixed_amount ? formatNaira(refereeRule.fixed_amount) : 'configured'}{' '}
                  for the new buyer — released on delivered+paid.
                </Text>
              </View>

              <View style={styles.card}>
                <View style={styles.cardHead}>
                  <Text style={[styles.cardTitle, { flex: 1 }]}>Construction Champions — introduce a project</Text>
                  <Pressable onPress={() => setProjOpen(true)} style={styles.smallBtn}>
                    <Text style={styles.smallBtnText}>Introduce a project</Text>
                  </Pressable>
                </View>
                <Text style={styles.footnote}>
                  Earn {projRule?.percent_rate ?? '—'}% of eligible merchandise value
                  {projRule?.max_per_order ? ` (cap ${formatNaira(projRule.max_per_order)})` : ''} on
                  qualifying project orders — released on delivered+paid.
                </Text>
                {(projects.data ?? []).length === 0 ? (
                  <Text style={styles.emptyText}>No project introductions yet.</Text>
                ) : (
                  (projects.data ?? []).map((p: any) => (
                    <View key={p.id} style={styles.projRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.projId}>{p.display_id || p.id.slice(0, 8)}</Text>
                        <Text style={styles.projMeta}>
                          {p.location} · {p.project_type || '—'} ·{' '}
                          {new Date(p.created_at).toLocaleDateString()}
                        </Text>
                      </View>
                      <View style={styles.statusPill}>
                        <Text style={styles.statusPillText}>{String(p.status).replace(/_/g, ' ')}</Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </>
          )}

          {tab === 'activity' && (
            <>
              <Text style={styles.footnote}>
                {(clicks.data ?? []).length} visits · {(refOrders.data ?? []).length} referred orders
              </Text>
              {(refOrders.data ?? []).length === 0 ? (
                <Text style={styles.emptyText}>No referral activity yet — share your link.</Text>
              ) : (
                (refOrders.data ?? []).map((o: any) => (
                  <View key={o.id} style={styles.card}>
                    <View style={styles.orderHead}>
                      <Text style={styles.projId}>{o.id.slice(0, 8)}</Text>
                      <Text style={styles.projMeta}>Buyer {o.sme_id?.slice(0, 8)}</Text>
                    </View>
                    <View style={styles.stageRow}>
                      {stages(o).map((s, i) => (
                        <View key={s.label} style={styles.stageWrap}>
                          <View style={[styles.stagePill, s.done && styles.stagePillDone]}>
                            <Text style={[styles.stageText, s.done && styles.stageTextDone]}>{s.label}</Text>
                          </View>
                          {i < stages(o).length - 1 && <Text style={styles.stageArrow}>→</Text>}
                        </View>
                      ))}
                    </View>
                  </View>
                ))
              )}
            </>
          )}

          {tab === 'history' && (
            <>
              {rewardRows.length === 0 ? (
                <Text style={styles.emptyText}>No reward history.</Text>
              ) : (
                rewardRows.map((r: any) => (
                  <View key={r.id} style={styles.projRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.projId}>{r.ledger_display_id || r.id.slice(0, 8)}</Text>
                      <Text style={styles.projMeta}>
                        {r.transaction_type || r.source} · {r.calc_kind || r.reward_type}
                        {r.expires_at ? ` · exp ${new Date(r.expires_at).toLocaleDateString()}` : ''}
                        {r.margin_decision ? ` · ${r.margin_decision}` : ''}
                      </Text>
                    </View>
                    <Text style={styles.statLabel}>{formatNaira(Number(r.reward_amount))}</Text>
                    <View
                      style={[
                        styles.statusPill,
                        r.status === 'earned' && { backgroundColor: colors.primarySoft },
                        ['reversed', 'cancelled', 'expired'].includes(r.status) && {
                          backgroundColor: colors.destructiveSoft,
                        },
                      ]}
                    >
                      <Text style={styles.statusPillText}>{r.status}</Text>
                    </View>
                  </View>
                ))
              )}
            </>
          )}

          {tab === 'redeem' && (
            <>
              {CREDIT_KINDS.map((k) => (
                <View key={k} style={styles.card}>
                  <View style={styles.cardHead}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { textTransform: 'capitalize' }]}>
                        {k.replace(/_/g, ' ')}
                      </Text>
                      <Text style={styles.projMeta}>
                        {k === 'transaction_credit'
                          ? 'Applied to order charges at checkout'
                          : k === 'delivery_credit'
                            ? 'Applied to delivery fees only'
                            : 'Per-rule discount'}
                      </Text>
                    </View>
                    <Text style={styles.statValue}>{formatNaira(kindTotal(walletRows, k, 'available'))}</Text>
                  </View>
                </View>
              ))}
              <Text style={styles.footnote}>
                Credits apply automatically at checkout — amount and combination are server-enforced.
              </Text>
            </>
          )}
        </ScreenColumn>
      </ScrollView>

      {/* Introduce-a-project form */}
      <Modal visible={projOpen} animationType="slide" transparent onRequestClose={() => setProjOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Introduce a project</Text>
            <ScrollView>
              <Text style={styles.fieldLabel}>Project location *</Text>
              <Input value={proj.location} onChangeText={(t) => setProj({ ...proj, location: t })} />
              <Text style={styles.fieldLabel}>Project type</Text>
              <Input
                value={proj.project_type}
                onChangeText={(t) => setProj({ ...proj, project_type: t })}
                placeholder="residential / commercial / infrastructure"
              />
              <Text style={styles.fieldLabel}>Material requirements *</Text>
              <Input
                value={proj.material_requirements}
                onChangeText={(t) => setProj({ ...proj, material_requirements: t })}
                placeholder="cement, rebar, blocks…"
                multiline
              />
              <Text style={styles.fieldLabel}>Estimated budget ₦</Text>
              <Input
                value={proj.estimated_budget}
                onChangeText={(t) => setProj({ ...proj, estimated_budget: t })}
                keyboardType="numeric"
              />
              <Text style={styles.fieldLabel}>Expected timeline</Text>
              <Input
                value={proj.expected_timeline}
                onChangeText={(t) => setProj({ ...proj, expected_timeline: t })}
                placeholder="e.g. next 3 months"
              />
              <Text style={styles.fieldLabel}>Contact method</Text>
              <Input
                value={proj.contact_method}
                onChangeText={(t) => setProj({ ...proj, contact_method: t })}
                placeholder="phone / email"
              />
              <Pressable
                style={styles.consentRow}
                onPress={() => setProj({ ...proj, buyer_consented: !proj.buyer_consented })}
              >
                <Ionicons
                  name={proj.buyer_consented ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={colors.primary}
                />
                <Text style={styles.consentText}>The buyer consented to be contacted *</Text>
              </Pressable>
            </ScrollView>
            <View style={styles.modalActions}>
              <Button title="Cancel" variant="ghost" onPress={() => setProjOpen(false)} fullWidth={false} />
              <Button
                title={submitProj.isPending ? 'Submitting…' : 'Submit'}
                onPress={() => submitProj.mutate()}
                disabled={submitProj.isPending}
                fullWidth={false}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md, marginBottom: spacing.xs },
  pageTitle: { ...typography.h2, color: colors.text },
  tabRow: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  tabChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.surface,
  },
  tabChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabChipText: { ...typography.caption, fontWeight: '600', color: colors.textMuted },
  tabChipTextActive: { color: colors.textOnPrimary },
  content: { paddingBottom: spacing['4xl'] },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statCard: {
    ...shadows.card,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
    minWidth: '30%',
    flexGrow: 1,
  },
  statLabel: { ...typography.micro, color: colors.textMuted },
  statValue: { ...typography.bodyStrong, marginTop: 2 },
  statHint: { fontSize: 10, color: colors.textMuted, marginTop: 2 },
  pointsNote: { ...typography.micro, color: colors.textMuted, marginTop: spacing.sm },
  footnote: { ...typography.micro, color: colors.textMuted, marginTop: spacing.sm },
  emptyText: { ...typography.body, color: colors.textMuted, marginTop: spacing.md },
  card: {
    ...shadows.card,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardTitle: { ...typography.bodyStrong, color: colors.text },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  linkText: {
    ...typography.caption,
    color: colors.textMuted,
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
  },
  smallBtnText: { ...typography.micro, color: colors.primary, fontWeight: '600' },
  projRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  projId: { ...typography.caption, fontWeight: '600', color: colors.text },
  projMeta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  statusPill: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  statusPillText: { fontSize: 10, color: colors.textMuted, fontWeight: '600' },
  orderHead: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  stageRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  stageWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stagePill: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  stagePillDone: { backgroundColor: colors.secondarySoft },
  stageText: { fontSize: 10, color: colors.textMuted },
  stageTextDone: { color: colors.secondary, fontWeight: '600' },
  stageArrow: { fontSize: 10, color: colors.textMuted },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    maxHeight: '90%',
  },
  modalTitle: { ...typography.h3, marginBottom: spacing.md },
  fieldLabel: { ...typography.micro, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  consentText: { ...typography.caption, color: colors.text },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
});
