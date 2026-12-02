import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/features/auth/AuthContext';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/Rewards.tsx — 6 tabs (overview / rules /
// transactions / mapping / codes / reports) over reward_program_settings,
// reward_rules, referral_rewards, referral_codes, referral_clicks.

const STATUSES = ['pending', 'earned', 'redeemed', 'paid', 'reversed', 'expired', 'cancelled'];
const TYPES = ['buyer_referral', 'vendor_referral', 'vendor_activation', 'purchase_loyalty', 'construction_professional', 'project_introducer', 'association_partner', 'credit_issuance', 'credit_redemption', 'manual'];
const TABS = ['overview', 'rules', 'transactions', 'mapping', 'codes', 'reports'] as const;
const TAB_LABEL: Record<string, string> = {
  overview: 'Overview', rules: 'Rules', transactions: 'Transactions', mapping: 'Mapping', codes: 'Codes', reports: 'Reports',
};
const maskId = (id?: string | null) => (id ? `${id.slice(0, 6)}…${id.slice(-4)}` : '—');

export default function AdminRewardsScreen() {
  const { show } = useToast();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]>('overview');
  const [ledSearch, setLedSearch] = useState('');
  const [ledStatus, setLedStatus] = useState('all');
  const [ledType, setLedType] = useState('all');
  const [codeSearch, setCodeSearch] = useState('');
  const [mapSearch, setMapSearch] = useState('');
  const [mapRun, setMapRun] = useState('');
  const [adjust, setAdjust] = useState(false);
  const [adjUser, setAdjUser] = useState('');
  const [adjPoints, setAdjPoints] = useState('');
  const [adjReason, setAdjReason] = useState('');

  const settings = useQuery({
    queryKey: ['reward-program-settings'],
    queryFn: async () => (await (supabase.from as any)('reward_program_settings').select('*').eq('id', true).maybeSingle()).data,
  });
  const rules = useQuery({
    queryKey: ['reward-rules'],
    queryFn: async () => (await (supabase.from as any)('reward_rules').select('*').order('priority', { ascending: false })).data || [],
  });
  const ledger = useQuery({
    queryKey: ['admin-reward-ledger'],
    queryFn: async () => {
      const { data } = await (supabase.from as any)('referral_rewards').select('*').order('created_at', { ascending: false }).limit(500);
      const ids = [...new Set<string>((data || []).map((r: any) => (r.referrer_user_id || r.vendor_id) as string).filter(Boolean))];
      const { data: dirs } = ids.length
        ? await (supabase.from('vendor_profiles') as any).select('user_id, business_name, vendor_id').in('user_id', ids)
        : { data: [] };
      const names = new Map((dirs || []).map((d: any) => [d.user_id, d.vendor_id || d.business_name]));
      return (data || []).map((r: any) => ({ ...r, ownerLabel: names.get(r.referrer_user_id || r.vendor_id) || 'User' }));
    },
  });
  const reports = useQuery({
    queryKey: ['reward-reports'],
    queryFn: async () => {
      const [codes, clicks, refOrders, rewards, vendorRewards, activation] = await Promise.all([
        (supabase.from as any)('referral_codes').select('id', { count: 'exact', head: true }),
        (supabase.from as any)('referral_clicks').select('id', { count: 'exact', head: true }),
        supabase.from('orders').select('id', { count: 'exact', head: true }).not('referrer_user_id', 'is', null),
        (supabase.from as any)('referral_rewards').select('id', { count: 'exact', head: true }),
        (supabase.from as any)('referral_rewards').select('id', { count: 'exact', head: true }).eq('source', 'vendor_acquisition'),
        (supabase.from as any)('referral_rewards').select('id', { count: 'exact', head: true }).eq('transaction_type', 'vendor_activation'),
      ]);
      return {
        codes: codes.count ?? 0, clicks: clicks.count ?? 0, refOrders: refOrders.count ?? 0,
        rewards: rewards.count ?? 0, vendorRewards: vendorRewards.count ?? 0, activationRewards: activation.count ?? 0,
      };
    },
  });
  const codes = useQuery({
    queryKey: ['admin-ref-codes', codeSearch],
    enabled: tab === 'codes',
    queryFn: async () => {
      let q = (supabase.from as any)('referral_codes').select('id, code, ref_code, user_id').order('created_at', { ascending: false }).limit(100);
      if (codeSearch) q = q.or(`code.ilike.%${codeSearch}%,ref_code.ilike.%${codeSearch}%,user_id.eq.${codeSearch}`);
      return (await q).data || [];
    },
  });
  const mapResults = useQuery({
    queryKey: ['reward-map', mapRun],
    enabled: !!mapRun,
    queryFn: async () => {
      const term = mapRun.trim();
      const results: any[] = [];
      const { data: rc } = await (supabase.from as any)('referral_codes')
        .select('*').or(`code.eq.${term.toUpperCase()},ref_code.eq.${term.toUpperCase()},user_id.eq.${term}`)
        .limit(3).maybeSingle();
      if (rc) {
        const { data: clicks } = await (supabase.from as any)('referral_clicks')
          .select('*').eq('code', rc.code).order('created_at', { ascending: false }).limit(5);
        const { data: orders } = await supabase
          .from('orders')
          .select('id, sme_id, vendor_id, total_amount, status, created_at')
          .eq('referrer_user_id', rc.user_id).order('created_at', { ascending: false }).limit(10);
        const { data: rewards } = await (supabase.from as any)('referral_rewards')
          .select('*').or(`referrer_user_id.eq.${rc.user_id},vendor_id.eq.${rc.user_id}`).limit(10);
        results.push({
          key: `ref-${rc.code}`, type: 'referral-code', id: rc.code, chain: [
            { stage: 'referrer', label: maskId(rc.user_id), detail: `code ${rc.code}${rc.ref_code ? ` · ref ${rc.ref_code}` : ''}` },
            ...(clicks || []).map((c: any) => ({ stage: 'visit', label: c.channel || 'click', detail: new Date(c.created_at).toLocaleString() })),
            ...(orders || []).map((o: any) => ({ stage: 'order', label: maskId(o.sme_id), detail: `${formatNaira(Number(o.total_amount))} · ${o.status}` })),
            ...(rewards || []).map((r: any) => ({ stage: 'reward', label: r.ledger_display_id || r.id.slice(0, 8), detail: `${formatNaira(Number(r.reward_amount))} · ${r.status} · ${r.source}` })),
          ],
        });
      }
      const { data: lr } = await (supabase.from as any)('referral_rewards')
        .select('*').or(`ledger_display_id.eq.${term},id.eq.${term},order_id.eq.${term}`).limit(5);
      for (const r of lr || []) {
        results.push({
          key: `led-${r.id}`, type: 'ledger', id: r.ledger_display_id || r.id.slice(0, 8), chain: [
            { stage: 'beneficiary', label: maskId(r.referrer_user_id || r.vendor_id), detail: '' },
            { stage: 'order', label: r.order_id ? maskId(r.order_id) : '—', detail: `EMV ${formatNaira(Number(r.emv || 0))}` },
            { stage: 'rule', label: r.rule_snapshot?.name || r.source, detail: `${r.calc_kind || r.reward_type} · ${r.margin_decision || '—'}` },
            { stage: 'reward', label: formatNaira(Number(r.reward_amount)), detail: r.status },
          ],
        });
      }
      return results;
    },
  });

  const markPaid = useMutation({
    mutationFn: async (id: string) => (supabase.from as any)('referral_rewards').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-reward-ledger'] });
      show('success', 'Marked paid');
    },
    onError: (e: Error) => show('error', e.message),
  });
  const saveSettings = useMutation({
    mutationFn: async (patch: any) => (supabase.from as any)('reward_program_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', true),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reward-program-settings'] });
      show('success', 'Programme settings saved');
    },
    onError: (e: Error) => show('error', e.message),
  });
  const deleteRule = useMutation({
    mutationFn: async (id: string) => (supabase.from as any)('reward_rules').delete().eq('id', id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reward-rules'] });
      show('success', 'Rule deleted');
    },
    onError: (e: Error) => show('error', e.message),
  });
  const applyAdjust = useMutation({
    mutationFn: async () => {
      const pts = Number(adjPoints);
      const rate = Number(settings.data?.points_to_naira || 10);
      if (!adjUser || !pts || !adjReason.trim()) throw new Error('User ID, points and reason required');
      return (supabase.from as any)('referral_rewards').insert({
        referrer_user_id: adjUser, order_amount: 0, reward_type: 'points', rate_used: 0,
        reward_amount: pts * rate, reward_kind: 'transaction_credit', source: 'manual',
        status: pts > 0 ? 'earned' : 'cancelled', points: pts, conversion_rate: rate,
        transaction_type: 'credit_issuance',
        note: `${adjReason} (admin ${user?.email || user?.id})`,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-reward-ledger'] });
      setAdjust(false);
      setAdjUser(''); setAdjPoints(''); setAdjReason('');
      show('success', 'Adjustment recorded');
    },
    onError: (e: Error) => show('error', e.message || 'Adjustment failed'),
  });

  const filteredLedger = useMemo(() => (ledger.data ?? []).filter((r: any) =>
    (ledStatus === 'all' || r.status === ledStatus) &&
    (ledType === 'all' || r.transaction_type === ledType || r.source === ledType) &&
    (!ledSearch || (r.ledger_display_id || '').toLowerCase().includes(ledSearch.toLowerCase()) || (r.ownerLabel || '').toLowerCase().includes(ledSearch.toLowerCase())),
  ), [ledger.data, ledStatus, ledType, ledSearch]);

  const analytics = useMemo(() => (ledger.data ?? []).reduce((m: any, r: any) => {
    m[r.status] = (m[r.status] || 0) + Number(r.reward_amount ?? 0);
    m.emv = (m.emv || 0) + Number(r.emv ?? 0);
    m.cost = (m.cost || 0) + Number(r.reward_amount ?? 0);
    return m;
  }, {}), [ledger.data]);

  const saveRefCode = async (id: string, refCode?: string) => {
    if (!refCode) return;
    await (supabase.from as any)('referral_codes').update({ ref_code: refCode.toUpperCase() }).eq('id', id);
    qc.invalidateQueries({ queryKey: ['admin-ref-codes'] });
    show('success', 'Code saved');
  };
  const resetToDisplayId = async (c: any) => {
    const { data: id } = await (supabase.rpc as any)('ref_code_default', { p_user_id: c.user_id });
    if (id) saveRefCode(c.id, id);
  };
  const resetAllCodes = async () => {
    Alert.alert('Reset Codes', 'Reset ALL referral codes to their display IDs?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset all', style: 'destructive', onPress: async () => {
          for (const c of codes.data ?? []) {
            const { data: id } = await (supabase.rpc as any)('ref_code_default', { p_user_id: c.user_id });
            if (id) await (supabase.from as any)('referral_codes').update({ ref_code: id }).eq('id', c.id);
          }
          qc.invalidateQueries({ queryKey: ['admin-ref-codes'] });
          show('success', 'All codes reset to display IDs');
        },
      },
    ]);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Rewards' }} />
      <Text style={styles.title}>Rewards</Text>
      <Text style={styles.subtitle}>Referral & loyalty programme management</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar}>
        {TABS.map((t) => (
          <Pressable key={t} style={[styles.tabBtn, tab === t && styles.tabBtnOn]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>{TAB_LABEL[t]}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === 'overview' && (
        <>
          <View style={styles.statGrid}>
            {STATUSES.map((s) => (
              <Pressable key={s} style={styles.statCard} onPress={() => { setLedStatus(s); setTab('transactions'); }}>
                <Text style={styles.statLabel}>{s}</Text>
                <Text style={styles.statValue}>{formatNaira(analytics[s] ?? 0)}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.statGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Eligible merchandise value</Text>
              <Text style={styles.statValue}>{formatNaira(analytics.emv ?? 0)}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Total reward cost</Text>
              <Text style={styles.statValue}>{formatNaira(analytics.cost ?? 0)}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Cost as % of EMV</Text>
              <Text style={styles.statValue}>{analytics.emv ? `${(100 * analytics.cost / analytics.emv).toFixed(1)}%` : '—'}</Text>
            </View>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Programme settings</Text>
            <SettingsField
              label="Points → ₦"
              value={`${settings.data?.points_to_naira ?? 10}`}
              onSave={(v) => saveSettings.mutate({ points_to_naira: Number(v) })}
            />
            <SettingsField
              label="Default expiry (days)"
              value={`${settings.data?.default_expiry_days ?? 90}`}
              onSave={(v) => saveSettings.mutate({ default_expiry_days: Number(v) })}
            />
            <View style={styles.switchRow}>
              <Switch
                value={!!settings.data?.enabled}
                onValueChange={(v) => saveSettings.mutate({ enabled: v })}
              />
              <Text style={styles.switchLabel}>Programme enabled</Text>
            </View>
            <View style={styles.switchRow}>
              <Switch
                value={!!settings.data?.allow_combine_with_promo}
                onValueChange={(v) => saveSettings.mutate({ allow_combine_with_promo: v })}
              />
              <Text style={styles.switchLabel}>Combine with promos</Text>
            </View>
          </View>
          <Button title="Manual points adjustment" variant="secondary" onPress={() => setAdjust(true)} />
        </>
      )}

      {tab === 'rules' && (
        rules.isLoading ? (
          <LoadingState label="Loading rules…" />
        ) : (rules.data ?? []).length === 0 ? (
          <EmptyState title="No rules" hint="Reward rules are managed on the web dashboard." />
        ) : (
          (rules.data ?? []).map((r: any) => (
            <View key={r.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{r.name || r.source}</Text>
                <Text style={styles.rowSub}>
                  {(r.programme_type || r.source)?.replace(/_/g, ' ')} · {r.calc_kind === 'percent' ? `${r.percent_rate}% of EMV` : r.calc_kind === 'fixed_naira' ? formatNaira(r.fixed_amount || 0) : r.points ? `${r.points} pts` : '—'}
                  {r.max_per_order ? ` · cap ${formatNaira(r.max_per_order)}` : ''}
                </Text>
              </View>
              <View style={[styles.badge, r.status === 'active' && r.enabled ? styles.badgeOn : styles.badgeOff]}>
                <Text style={[styles.badgeText, r.status === 'active' && r.enabled ? styles.badgeTextOn : styles.badgeTextOff]}>{r.status || (r.enabled ? 'on' : 'off')}</Text>
              </View>
              <Pressable hitSlop={8} onPress={() => deleteRule.mutate(r.id)}>
                <Ionicons name="trash-outline" size={17} color={colors.destructive} />
              </Pressable>
            </View>
          ))
        )
      )}

      {tab === 'transactions' && (
        <>
          <TextInput
            style={styles.input}
            placeholder="Search ledger id or owner…"
            placeholderTextColor={colors.textMuted}
            value={ledSearch}
            onChangeText={setLedSearch}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {['all', ...STATUSES].map((s) => (
              <Pressable key={s} style={[styles.chip, ledStatus === s && styles.chipOn]} onPress={() => setLedStatus(s)}>
                <Text style={[styles.chipText, ledStatus === s && styles.chipTextOn]}>{s === 'all' ? 'All statuses' : s}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {['all', ...TYPES].map((s) => (
              <Pressable key={s} style={[styles.chip, ledType === s && styles.chipOn]} onPress={() => setLedType(s)}>
                <Text style={[styles.chipText, ledType === s && styles.chipTextOn]}>{s === 'all' ? 'All types' : s.replace(/_/g, ' ')}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {ledger.isLoading ? (
            <LoadingState label="Loading ledger…" />
          ) : filteredLedger.length === 0 ? (
            <EmptyState title="No rewards match" hint="Adjust the filters." />
          ) : (
            filteredLedger.map((r: any) => (
              <View key={r.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{r.ledger_display_id || r.id.slice(0, 8)}</Text>
                  <Text style={styles.rowSub}>
                    {r.ownerLabel} · {(r.transaction_type || r.source)?.replace(/_/g, ' ')} · {r.calc_kind || r.reward_type}
                    {r.emv ? ` · EMV ${formatNaira(r.emv)}` : ''}
                  </Text>
                  <Text style={styles.rowMeta}>
                    {r.proposed_amount != null && r.proposed_amount !== r.reward_amount ? `${formatNaira(r.proposed_amount)} → ` : ''}
                    {formatNaira(Number(r.reward_amount))} · {new Date(r.created_at).toLocaleDateString()}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <View style={[styles.badge, r.status === 'paid' ? styles.badgeOn : r.status === 'cancelled' || r.status === 'reversed' ? styles.badgeDanger : styles.badgeOff]}>
                    <Text style={[styles.badgeText, r.status === 'paid' ? styles.badgeTextOn : r.status === 'cancelled' || r.status === 'reversed' ? { color: colors.destructive } : styles.badgeTextOff]}>{r.status}</Text>
                  </View>
                  {r.status === 'earned' && (
                    <Button title="Mark paid" onPress={() => markPaid.mutate(r.id)} disabled={markPaid.isPending} />
                  )}
                </View>
              </View>
            ))
          )}
        </>
      )}

      {tab === 'mapping' && (
        <>
          <View style={styles.searchRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Referral code, user/SME/vendor/order/ledger id…"
              placeholderTextColor={colors.textMuted}
              value={mapSearch}
              onChangeText={setMapSearch}
              autoCapitalize="none"
            />
            <Button title="Trace" onPress={() => setMapRun(mapSearch)} disabled={!mapSearch.trim()} />
          </View>
          {mapResults.isLoading ? (
            <LoadingState label="Tracing…" />
          ) : !mapRun ? (
            <Text style={styles.hint}>Search a referral code or id to trace the chain.</Text>
          ) : (mapResults.data ?? []).length === 0 ? (
            <EmptyState title="No matches" hint="No referral code or ledger entry matched." />
          ) : (
            (mapResults.data ?? []).map((m: any) => (
              <View key={m.key} style={styles.card}>
                <Text style={styles.cardTitle}>{m.type} · {m.id}</Text>
                {m.chain.map((c: any, i: number) => (
                  <View key={i} style={styles.chainRow}>
                    <View style={styles.chainStage}>
                      <Text style={styles.chainStageText}>{c.stage}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{c.label}</Text>
                      {!!c.detail && <Text style={styles.rowSub}>{c.detail}</Text>}
                    </View>
                  </View>
                ))}
              </View>
            ))
          )}
        </>
      )}

      {tab === 'codes' && (
        <>
          <View style={styles.searchRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Search vendor/user id…"
              placeholderTextColor={colors.textMuted}
              value={codeSearch}
              onChangeText={setCodeSearch}
              autoCapitalize="none"
            />
            <Button title="Reset all" variant="secondary" onPress={resetAllCodes} />
          </View>
          {codes.isLoading ? (
            <LoadingState label="Loading codes…" />
          ) : (codes.data ?? []).length === 0 ? (
            <EmptyState title="No codes" hint="Referral codes appear here." />
          ) : (
            (codes.data ?? []).map((c: any) => (
              <View key={c.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{c.code}</Text>
                  <Text style={styles.rowSub}>ref: {c.ref_code || '—'} · {maskId(c.user_id)}</Text>
                </View>
                <Button title="Set to display ID" variant="secondary" onPress={() => resetToDisplayId(c)} />
              </View>
            ))
          )}
        </>
      )}

      {tab === 'reports' && (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Buyer referral funnel</Text>
            <ReportRow label="Referral codes issued" value={`${reports.data?.codes ?? 0}`} />
            <ReportRow label="Clicks/visits" value={`${reports.data?.clicks ?? 0}`} />
            <ReportRow label="Referred orders" value={`${reports.data?.refOrders ?? 0}`} />
            <ReportRow label="Rewards issued" value={`${reports.data?.rewards ?? 0}`} />
            <ReportRow label="Conversion (visit→order)" value={reports.data?.clicks ? `${(100 * reports.data.refOrders / reports.data.clicks).toFixed(1)}%` : '—'} />
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Vendor referral funnel</Text>
            <ReportRow label="Vendors referred" value={`${reports.data?.vendorRewards ?? 0}`} />
            <ReportRow label="Activation rewards" value={`${reports.data?.activationRewards ?? 0}`} />
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Cost & liability</Text>
            <ReportRow label="Total reward cost" value={formatNaira(analytics.cost ?? 0)} />
            <ReportRow label="Paid out" value={formatNaira(analytics.paid ?? 0)} />
            <ReportRow label="Earned (liability)" value={formatNaira(analytics.earned ?? 0)} />
            <ReportRow label="Pending" value={formatNaira(analytics.pending ?? 0)} />
          </View>
        </>
      )}

      <Modal visible={adjust} transparent animationType="fade" onRequestClose={() => setAdjust(false)}>
        <Pressable style={styles.backdrop} onPress={() => setAdjust(false)}>
          <Pressable style={styles.dialog} onPress={() => {}}>
            <Text style={styles.dialogTitle}>Manual points adjustment</Text>
            <TextInput style={styles.input} placeholder="User ID" placeholderTextColor={colors.textMuted} value={adjUser} onChangeText={setAdjUser} autoCapitalize="none" />
            <TextInput style={[styles.input, { marginTop: spacing.sm }]} placeholder="Points (negative to deduct)" placeholderTextColor={colors.textMuted} value={adjPoints} onChangeText={setAdjPoints} keyboardType="numbers-and-punctuation" />
            <TextInput style={[styles.input, { marginTop: spacing.sm }]} placeholder="Reason (required)" placeholderTextColor={colors.textMuted} value={adjReason} onChangeText={setAdjReason} />
            <View style={styles.dialogActions}>
              <Button title="Cancel" variant="secondary" onPress={() => setAdjust(false)} />
              <Button title={applyAdjust.isPending ? 'Applying…' : 'Apply'} onPress={() => applyAdjust.mutate()} disabled={applyAdjust.isPending} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

function SettingsField({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    setSynced(value);
    setV(value);
  }
  return (
    <View style={styles.settingsRow}>
      <Text style={styles.settingsLabel}>{label}</Text>
      <TextInput style={[styles.input, styles.settingsInput]} value={v} onChangeText={setV} keyboardType="decimal-pad" onBlur={() => v !== value && onSave(v)} />
    </View>
  );
}

function ReportRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.reportRow}>
      <Text style={styles.rowSub}>{label}</Text>
      <Text style={styles.rowTitle}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  tabBar: { flexGrow: 0, marginTop: spacing.md, marginBottom: spacing.sm },
  tabBtn: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.md, paddingVertical: 8, marginRight: 6, backgroundColor: colors.surface,
  },
  tabBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  tabTextOn: { color: colors.textOnPrimary },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statCard: {
    flexGrow: 1, flexBasis: '30%',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm,
  },
  statLabel: { ...typography.caption, fontSize: 11, color: colors.textMuted, textTransform: 'capitalize' },
  statValue: { ...typography.bodyStrong, color: colors.text, marginTop: 2 },
  card: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.md, marginTop: spacing.sm,
  },
  cardTitle: { ...typography.bodyStrong, color: colors.text, marginBottom: spacing.xs },
  settingsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm, gap: spacing.sm },
  settingsLabel: { ...typography.caption, color: colors.textMuted, flex: 1 },
  settingsInput: { width: 100, textAlign: 'right' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  switchLabel: { ...typography.body, color: colors.text },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8, color: colors.text, backgroundColor: colors.surface,
  },
  chipRow: { flexGrow: 0, marginTop: spacing.sm },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 6, marginRight: 6, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextOn: { color: colors.textOnPrimary, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm,
  },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  rowSub: { ...typography.caption, color: colors.textMuted },
  rowMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted, marginTop: 2 },
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  badgeOn: { backgroundColor: colors.successSoft },
  badgeOff: { backgroundColor: colors.border },
  badgeDanger: { backgroundColor: colors.destructiveSoft },
  badgeText: { ...typography.caption, fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  badgeTextOn: { color: colors.success },
  badgeTextOff: { color: colors.textMuted },
  searchRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  hint: { ...typography.caption, color: colors.textMuted, fontStyle: 'italic', marginTop: spacing.md },
  chainRow: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  chainStage: {
    backgroundColor: colors.primarySoft, borderRadius: radius.sm,
    paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start',
  },
  chainStageText: { ...typography.caption, fontSize: 10, fontWeight: '700', color: colors.primary, textTransform: 'uppercase' },
  reportRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.md },
  dialog: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md },
  dialogTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
});
