import React, { useMemo, useState } from 'react';
import {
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
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/settings/OrderChargesPage.tsx — system_settings
// key='order_charges' (grouped {standard,groupBuy,priceLock,rfq} + mirrored
// legacy flat keys), order_charge_rules CRUD, admin_charge_rule_performance
// RPC. Defaults/labels mirror hooks/useOrderCharges.ts.

type DeliveryByLocation = { default: number; states: Record<string, number> };
type CustomCharge = { id: string; label: string; type: 'percent' | 'fixed'; value: number; visible: boolean };
type SectionCharges = {
  adminFeePercent: number;
  vatPercent: number;
  deliveryByLocation: DeliveryByLocation;
  freeDeliveryThreshold?: number;
  customCharges: CustomCharge[];
};
type Charges = { standard: SectionCharges; groupBuy: SectionCharges; priceLock: SectionCharges; rfq: SectionCharges };

const DEFAULTS: Charges = {
  standard: { adminFeePercent: 0, vatPercent: 7.5, deliveryByLocation: { default: 2500, states: {} }, freeDeliveryThreshold: 50000, customCharges: [] },
  groupBuy: { adminFeePercent: 0, vatPercent: 7.5, deliveryByLocation: { default: 1500, states: {} }, customCharges: [] },
  priceLock: { adminFeePercent: 0, vatPercent: 7.5, deliveryByLocation: { default: 2500, states: {} }, freeDeliveryThreshold: 50000, customCharges: [] },
  rfq: { adminFeePercent: 0, vatPercent: 7.5, deliveryByLocation: { default: 2500, states: {} }, freeDeliveryThreshold: 0, customCharges: [] },
};

const num = (v: unknown, fb: number) => (Number.isFinite(Number(v)) ? Number(v) : fb);
const parseSection = (raw: any, fb: SectionCharges): SectionCharges => ({
  adminFeePercent: num(raw?.adminFeePercent, fb.adminFeePercent),
  vatPercent: num(raw?.vatPercent, fb.vatPercent),
  deliveryByLocation: {
    default: num(raw?.deliveryByLocation?.default, fb.deliveryByLocation.default),
    states: Object.fromEntries(
      Object.entries(raw?.deliveryByLocation?.states ?? {}).map(([k, v]) => [k, num(v, 0)]),
    ),
  },
  freeDeliveryThreshold: raw?.freeDeliveryThreshold != null ? num(raw.freeDeliveryThreshold, fb.freeDeliveryThreshold ?? 0) : fb.freeDeliveryThreshold,
  customCharges: Array.isArray(raw?.customCharges)
    ? raw.customCharges.map((c: any, i: number) => ({
        id: c.id ?? `cc-${i}`,
        label: c.label ?? 'Custom charge',
        type: c.type === 'percent' ? 'percent' : 'fixed',
        value: num(c.value, 0),
        visible: c.visible !== false,
      }))
    : [],
});

const SECTIONS = ['standard', 'groupBuy', 'priceLock', 'rfq'] as const;
const SECTION_LABEL: Record<string, string> = { standard: 'Standard Order', groupBuy: 'Group Buy', priceLock: 'Price Lock', rfq: 'RFQ Order' };
const TABS = ['chargeRules', 'performance', ...SECTIONS] as const;
const TAB_LABEL: Record<string, string> = { chargeRules: 'Charge Rules', performance: 'Performance', ...SECTION_LABEL };

const TXN_TYPES = ['all', 'standard', 'group_buy', 'price_lock', 'rfq'] as const;
const TXN_LABEL: Record<string, string> = { all: 'All types', standard: 'Standard', group_buy: 'Group Buy', price_lock: 'Price Lock', rfq: 'RFQ' };
const SCOPES = ['global', 'category', 'product', 'location', 'vendor'] as const;
const SCOPE_LABEL: Record<string, string> = { global: 'Global', category: 'Category', product: 'Product', location: 'Location', vendor: 'Vendor' };

type Rule = Record<string, any> & { id: string; name: string; scope_type: string; transaction_type: string; charge_kind: string; charge_type: 'percent' | 'fixed'; value: number; label: string | null; priority: number; is_active: boolean };

const scopeDetail = (r: Rule) =>
  r.scope_type === 'category' ? r.categories?.name ?? '—'
  : r.scope_type === 'product' ? r.unified_products?.name ?? '—'
  : r.scope_type === 'vendor' ? r.vendor_profiles?.business_name ?? '—'
  : r.scope_type === 'location' ? r.location_key ?? '—' : 'All';

export default function OrderChargesScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [tab, setTab] = useState<(typeof TABS)[number]>('chargeRules');
  const [scopeFilter, setScopeFilter] = useState<string>('all');
  const [ruleModal, setRuleModal] = useState(false);

  const chargesQuery = useQuery({
    queryKey: ['order-charges'],
    queryFn: async () => {
      const { data, error } = await supabase.from('system_settings').select('value').eq('key', 'order_charges').maybeSingle();
      if (error) throw error;
      return data?.value as any;
    },
  });
  const [charges, setCharges] = useState<Charges>(DEFAULTS);
  const [syncedCharges, setSyncedCharges] = useState(chargesQuery.data);
  if (chargesQuery.data !== syncedCharges) {
    setSyncedCharges(chargesQuery.data);
    const v = chargesQuery.data;
    if (v) {
      setCharges({
        standard: parseSection(v.standard, DEFAULTS.standard),
        groupBuy: parseSection(v.groupBuy, DEFAULTS.groupBuy),
        priceLock: parseSection(v.priceLock, DEFAULTS.priceLock),
        rfq: parseSection(v.rfq, DEFAULTS.rfq),
      });
    }
  }

  const rulesQuery = useQuery({
    queryKey: ['admin-order-charge-rules'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('order_charge_rules')
        .select('*, categories(name), unified_products(name), vendor_profiles(business_name)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as Rule[];
    },
  });

  const perfQuery = useQuery({
    queryKey: ['admin-charge-rule-performance'],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('admin_charge_rule_performance');
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const invalidateRules = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-order-charge-rules'] });
    queryClient.invalidateQueries({ queryKey: ['active-order-charge-rules'] });
  };

  const saveCharges = useMutation({
    mutationFn: async () => {
      const value = {
        ...charges,
        adminFeePercent: charges.standard.adminFeePercent,
        vatPercent: charges.standard.vatPercent,
        deliveryCharge: charges.standard.deliveryByLocation.default,
        freeDeliveryThreshold: charges.standard.freeDeliveryThreshold ?? 0,
        groupBuyDeliveryCharge: charges.groupBuy.deliveryByLocation.default,
        groupBuyAdminFeePercent: charges.groupBuy.adminFeePercent,
        priceLockAdminFeePercent: charges.priceLock.adminFeePercent,
        rfqAdminFeePercent: charges.rfq.adminFeePercent,
      };
      const { data: existing } = await supabase.from('system_settings').select('id').eq('key', 'order_charges').maybeSingle();
      const payload = {
        value,
        is_public: true,
        description: 'Order charges (3-section: standard / group buy / price lock) with location-based delivery',
      };
      const { error } = existing
        ? await supabase.from('system_settings').update(payload).eq('key', 'order_charges')
        : await supabase.from('system_settings').insert([{ key: 'order_charges', ...payload }]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['order-charges'] });
      show('success', 'Order charges updated');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to save'),
  });

  const toggleRule = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from('order_charge_rules').update({ is_active }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidateRules,
    onError: (e: Error) => show('error', e.message),
  });

  const deleteRule = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('order_charge_rules').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidateRules,
    onError: (e: Error) => show('error', e.message),
  });

  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data]);
  const scopedRules = useMemo(() => (scopeFilter === 'all' ? rules : rules.filter((r) => r.scope_type === scopeFilter)), [rules, scopeFilter]);

  const patchSection = (key: (typeof SECTIONS)[number], patch: Partial<SectionCharges>) =>
    setCharges((c) => ({ ...c, [key]: { ...c[key], ...patch } }));

  const sectionEditor = (key: (typeof SECTIONS)[number]) => {
    const s = charges[key];
    const setDel = (patch: Partial<DeliveryByLocation>) => patchSection(key, { deliveryByLocation: { ...s.deliveryByLocation, ...patch } });
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{SECTION_LABEL[key]} Charges</Text>
        <View style={styles.fieldGrid}>
          <View style={styles.fieldHalf}>
            <Text style={styles.fieldLabel}>Admin fee %</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={`${s.adminFeePercent}`} onChangeText={(t) => patchSection(key, { adminFeePercent: num(t, 0) })} />
          </View>
          <View style={styles.fieldHalf}>
            <Text style={styles.fieldLabel}>VAT %</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={`${s.vatPercent}`} onChangeText={(t) => patchSection(key, { vatPercent: num(t, 0) })} />
          </View>
        </View>
        <View style={styles.fieldGrid}>
          <View style={styles.fieldHalf}>
            <Text style={styles.fieldLabel}>Default delivery (₦)</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={`${s.deliveryByLocation.default}`} onChangeText={(t) => setDel({ default: num(t, 0) })} />
          </View>
          {key !== 'groupBuy' && (
            <View style={styles.fieldHalf}>
              <Text style={styles.fieldLabel}>Free-delivery threshold (₦)</Text>
              <TextInput style={styles.input} keyboardType="decimal-pad" value={`${s.freeDeliveryThreshold ?? 0}`} onChangeText={(t) => patchSection(key, { freeDeliveryThreshold: num(t, 0) })} />
            </View>
          )}
        </View>

        <Text style={styles.subhead}>Delivery by location</Text>
        {Object.entries(s.deliveryByLocation.states).map(([k, fee]) => (
          <View key={k} style={styles.locRow}>
            <Text style={styles.locKey}>{k}</Text>
            <TextInput
              style={[styles.input, styles.locInput]}
              keyboardType="decimal-pad"
              value={`${fee}`}
              onChangeText={(t) => setDel({ states: { ...s.deliveryByLocation.states, [k]: num(t, 0) } })}
            />
            <Pressable
              hitSlop={8}
              onPress={() => {
                const { [k]: _drop, ...rest } = s.deliveryByLocation.states;
                setDel({ states: rest });
              }}
            >
              <Ionicons name="trash-outline" size={16} color={colors.destructive} />
            </Pressable>
          </View>
        ))}
        <LocationAdder onAdd={(k, fee) => setDel({ states: { ...s.deliveryByLocation.states, [k]: fee } })} />

        <Text style={styles.subhead}>Custom charges</Text>
        {s.customCharges.map((c) => (
          <View key={c.id} style={styles.locRow}>
            <Text style={styles.locKey} numberOfLines={1}>{c.label}</Text>
            <Text style={styles.ccValue}>{c.type === 'percent' ? `${c.value}%` : formatNaira(c.value)}</Text>
            <Switch value={c.visible} onValueChange={(v) => patchSection(key, { customCharges: s.customCharges.map((x) => (x.id === c.id ? { ...x, visible: v } : x)) })} />
            <Pressable hitSlop={8} onPress={() => patchSection(key, { customCharges: s.customCharges.filter((x) => x.id !== c.id) })}>
              <Ionicons name="trash-outline" size={16} color={colors.destructive} />
            </Pressable>
          </View>
        ))}
        <ChargeAdder onAdd={(c) => patchSection(key, { customCharges: [...s.customCharges, { ...c, id: `cc-${Date.now()}` }] })} />

        <Text style={styles.subhead}>{SECTION_LABEL[key]} rules</Text>
        {rules.filter((r) => r.transaction_type === (key === 'groupBuy' ? 'group_buy' : key === 'priceLock' ? 'price_lock' : key === 'rfq' ? 'rfq' : 'standard') || r.transaction_type === 'all').length === 0 ? (
          <Text style={styles.hint}>No rules target this transaction type.</Text>
        ) : (
          rules
            .filter((r) => r.transaction_type === (key === 'groupBuy' ? 'group_buy' : key === 'priceLock' ? 'price_lock' : key === 'rfq' ? 'rfq' : 'standard') || r.transaction_type === 'all')
            .map((r) => (
              <View key={r.id} style={styles.locRow}>
                <Text style={styles.locKey} numberOfLines={1}>{r.name}</Text>
                <Text style={styles.ccValue}>{r.charge_type === 'percent' ? `${r.value}%` : formatNaira(r.value)}</Text>
                <Switch value={r.is_active} onValueChange={(v) => toggleRule.mutate({ id: r.id, is_active: v })} />
              </View>
            ))
        )}

        <View style={styles.saveRow}>
          <Button title={saveCharges.isPending ? 'Saving…' : 'Save Order Charges'} onPress={() => saveCharges.mutate()} disabled={saveCharges.isPending} />
        </View>
      </View>
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Order Charges' }} />
      <Text style={styles.title}>Order Charges</Text>
      <Text style={styles.subtitle}>Configure platform fees, VAT, delivery, and scoped charge rules</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar}>
        {TABS.map((t) => (
          <Pressable key={t} style={[styles.tabBtn, tab === t && styles.tabBtnOn]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>{TAB_LABEL[t]}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === 'chargeRules' && (
        <>
          <View style={styles.rowBetween}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
              {['all', ...SCOPES].map((s) => (
                <Pressable key={s} style={[styles.chip, scopeFilter === s && styles.chipOn]} onPress={() => setScopeFilter(s)}>
                  <Text style={[styles.chipText, scopeFilter === s && styles.chipTextOn]}>{s === 'all' ? 'All scopes' : SCOPE_LABEL[s]}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable style={styles.addBtn} onPress={() => setRuleModal(true)}>
              <Ionicons name="add" size={16} color={colors.textOnPrimary} />
              <Text style={styles.addBtnText}>New Rule</Text>
            </Pressable>
          </View>
          {rulesQuery.isLoading ? (
            <LoadingState label="Loading rules…" />
          ) : scopedRules.length === 0 ? (
            <EmptyState title="No charge rules" hint="Create a rule to override charges for a scope." />
          ) : (
            scopedRules.map((r) => (
              <View key={r.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>{r.name}</Text>
                  <Text style={styles.rowSub}>
                    {SCOPE_LABEL[r.scope_type]} · {scopeDetail(r)} · {TXN_LABEL[r.transaction_type] ?? r.transaction_type} · {r.charge_kind === 'admin_fee' ? 'Admin fee' : (r.label ?? 'Custom')}
                  </Text>
                  <Text style={styles.rowMeta}>P{r.priority} · {r.is_active ? 'active' : 'inactive'}</Text>
                </View>
                <Text style={styles.ruleValue}>{r.charge_type === 'percent' ? `${r.value}%` : formatNaira(r.value)}</Text>
                <Switch value={r.is_active} onValueChange={(v) => toggleRule.mutate({ id: r.id, is_active: v })} />
                <Pressable hitSlop={8} onPress={() => deleteRule.mutate(r.id)}>
                  <Ionicons name="trash-outline" size={17} color={colors.destructive} />
                </Pressable>
              </View>
            ))
          )}
        </>
      )}

      {tab === 'performance' && (
        perfQuery.isLoading ? (
          <LoadingState label="Loading performance…" />
        ) : (perfQuery.data ?? []).length === 0 ? (
          <EmptyState title="No data yet" hint="Charge-rule application stats appear here as orders apply rules." />
        ) : (
          <>
            <Text style={styles.countLine}>
              {(perfQuery.data ?? []).reduce((s: number, r: any) => s + Number(r.applications || 0), 0)} total charge applications
            </Text>
            {(perfQuery.data ?? []).map((r: any, i: number) => (
              <View key={r.rule_id ?? `src-${i}`} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>{r.rule_name}</Text>
                  <Text style={styles.rowSub}>{r.charge_kind} · {SCOPE_LABEL[r.scope_type] ?? r.scope_type} · {TXN_LABEL[r.transaction_type] ?? r.transaction_type}</Text>
                  <Text style={styles.rowMeta}>{r.last_applied_at ? `Last applied ${new Date(r.last_applied_at).toLocaleDateString()}` : 'Never applied'}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.ruleValue}>{r.applications}×</Text>
                  <Text style={styles.rowMeta}>{formatNaira(r.total_amount)} total · {formatNaira(r.avg_amount)} avg</Text>
                </View>
              </View>
            ))}
          </>
        )
      )}

      {SECTIONS.map((s) => (tab === s ? <View key={s}>{sectionEditor(s)}</View> : null))}

      <NewRuleModal visible={ruleModal} onClose={() => setRuleModal(false)} onSaved={invalidateRules} />
    </ScrollView>
  );
}

function LocationAdder({ onAdd }: { onAdd: (key: string, fee: number) => void }) {
  const [key, setKey] = useState('');
  const [fee, setFee] = useState('');
  return (
    <View style={styles.locRow}>
      <TextInput style={[styles.input, { flex: 1 }]} placeholder="State or State|City" placeholderTextColor={colors.textMuted} value={key} onChangeText={setKey} />
      <TextInput style={[styles.input, styles.locInput]} placeholder="₦" placeholderTextColor={colors.textMuted} keyboardType="decimal-pad" value={fee} onChangeText={setFee} />
      <Pressable
        style={styles.addMini}
        onPress={() => {
          if (key.trim() && fee.trim()) {
            onAdd(key.trim(), Number(fee) || 0);
            setKey(''); setFee('');
          }
        }}
      >
        <Ionicons name="add" size={16} color={colors.textOnPrimary} />
      </Pressable>
    </View>
  );
}

function ChargeAdder({ onAdd }: { onAdd: (c: Omit<CustomCharge, 'id'>) => void }) {
  const [label, setLabel] = useState('');
  const [type, setType] = useState<'percent' | 'fixed'>('fixed');
  const [value, setValue] = useState('');
  return (
    <View>
      <View style={styles.locRow}>
        <TextInput style={[styles.input, { flex: 1 }]} placeholder="Label (e.g. Loading Truck)" placeholderTextColor={colors.textMuted} value={label} onChangeText={setLabel} />
        <Pressable style={styles.addMini} onPress={() => { if (label.trim() && value.trim()) { onAdd({ label: label.trim(), type, value: Number(value) || 0, visible: true }); setLabel(''); setValue(''); } }}>
          <Ionicons name="add" size={16} color={colors.textOnPrimary} />
        </Pressable>
      </View>
      <View style={styles.locRow}>
        {(['fixed', 'percent'] as const).map((t) => (
          <Pressable key={t} style={[styles.chip, type === t && styles.chipOn]} onPress={() => setType(t)}>
            <Text style={[styles.chipText, type === t && styles.chipTextOn]}>{t === 'fixed' ? '₦ fixed' : '% percent'}</Text>
          </Pressable>
        ))}
        <TextInput style={[styles.input, styles.locInput]} placeholder="Value" placeholderTextColor={colors.textMuted} keyboardType="decimal-pad" value={value} onChangeText={setValue} />
      </View>
    </View>
  );
}

function NewRuleModal({ visible, onClose, onSaved }: { visible: boolean; onClose: () => void; onSaved: () => void }) {
  const { show } = useToast();
  const [form, setForm] = useState({
    name: '',
    transaction_type: 'standard' as string,
    scope_type: 'global' as string,
    scope_value: '',
    charge_kind: 'custom' as string,
    label: '',
    charge_type: 'percent' as 'percent' | 'fixed',
    value: '',
    priority: '100',
  });
  const categories = useQuery({
    queryKey: ['admin-categories'],
    enabled: visible && form.scope_type === 'category',
    queryFn: async () => {
      const { data } = await supabase.from('categories').select('id, name').order('name');
      return data ?? [];
    },
  });
  const vendors = useQuery({
    queryKey: ['rule-vendors'],
    enabled: visible && form.scope_type === 'vendor',
    queryFn: async () => {
      const { data } = await supabase.from('vendor_profiles').select('user_id, business_name').order('business_name').limit(200);
      return data ?? [];
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const input: Record<string, unknown> = {
        name: form.name.trim(),
        transaction_type: form.transaction_type,
        scope_type: form.scope_type,
        charge_kind: form.charge_kind,
        label: form.label.trim() || null,
        charge_type: form.charge_type,
        value: Number(form.value) || 0,
        priority: parseInt(form.priority || '100', 10),
        is_active: true,
        created_by: u.user?.id,
      };
      if (form.scope_type === 'category') input.category_id = form.scope_value || null;
      if (form.scope_type === 'product') input.product_id = form.scope_value || null;
      if (form.scope_type === 'vendor') input.vendor_id = form.scope_value || null;
      if (form.scope_type === 'location') input.location_key = form.scope_value || null;
      const { error } = await supabase.from('order_charge_rules').insert(input);
      if (error) throw error;
    },
    onSuccess: () => {
      onSaved();
      onClose();
      show('success', 'Charge rule created');
      setForm({ name: '', transaction_type: 'standard', scope_type: 'global', scope_value: '', charge_kind: 'custom', label: '', charge_type: 'percent', value: '', priority: '100' });
    },
    onError: (e: Error) => show('error', e.message || 'Failed to create rule'),
  });

  const chip = (field: 'transaction_type' | 'scope_type' | 'charge_kind' | 'charge_type', options: readonly string[], labels?: Record<string, string>) => (
    <View style={styles.roleWrap}>
      {options.map((o) => (
        <Pressable key={o} style={[styles.chip, form[field] === o && styles.chipOn]} onPress={() => setForm((f) => ({ ...f, [field]: o, ...(field === 'scope_type' ? { scope_value: '' } : {}) }))}>
          <Text style={[styles.chipText, form[field] === o && styles.chipTextOn]}>{labels?.[o] ?? o}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.sheetTitle}>New Charge Rule</Text>
            <Text style={styles.fieldLabel}>Name</Text>
            <TextInput style={styles.input} value={form.name} onChangeText={(t) => setForm((f) => ({ ...f, name: t }))} placeholder="e.g. Lagos delivery surcharge" placeholderTextColor={colors.textMuted} />
            <Text style={styles.fieldLabel}>Transaction type</Text>
            {chip('transaction_type', TXN_TYPES, TXN_LABEL)}
            <Text style={styles.fieldLabel}>Scope</Text>
            {chip('scope_type', SCOPES, SCOPE_LABEL)}
            {form.scope_type === 'category' && (
              <View style={styles.roleWrap}>
                {(categories.data ?? []).map((c) => (
                  <Pressable key={c.id} style={[styles.chip, form.scope_value === c.id && styles.chipOn]} onPress={() => setForm((f) => ({ ...f, scope_value: c.id }))}>
                    <Text style={[styles.chipText, form.scope_value === c.id && styles.chipTextOn]}>{c.name}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {form.scope_type === 'vendor' && (
              <View style={styles.roleWrap}>
                {(vendors.data ?? []).map((v) => (
                  <Pressable key={v.user_id} style={[styles.chip, form.scope_value === v.user_id && styles.chipOn]} onPress={() => setForm((f) => ({ ...f, scope_value: v.user_id }))}>
                    <Text style={[styles.chipText, form.scope_value === v.user_id && styles.chipTextOn]}>{v.business_name}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {(form.scope_type === 'product' || form.scope_type === 'location') && (
              <TextInput
                style={styles.input}
                value={form.scope_value}
                onChangeText={(t) => setForm((f) => ({ ...f, scope_value: t }))}
                placeholder={form.scope_type === 'product' ? 'Product ID' : 'Location key (e.g. Lagos or Lagos|Ikeja)'}
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
              />
            )}
            <Text style={styles.fieldLabel}>Charge kind</Text>
            {chip('charge_kind', ['admin_fee', 'custom'], { admin_fee: 'Admin fee', custom: 'Custom charge' })}
            {form.charge_kind === 'custom' && (
              <>
                <Text style={styles.fieldLabel}>Display label</Text>
                <TextInput style={styles.input} value={form.label} onChangeText={(t) => setForm((f) => ({ ...f, label: t }))} placeholder="e.g. Loading fee" placeholderTextColor={colors.textMuted} />
              </>
            )}
            <Text style={styles.fieldLabel}>Charge type</Text>
            {chip('charge_type', ['percent', 'fixed'], { percent: '% Percent', fixed: '₦ Fixed' })}
            <View style={styles.fieldGrid}>
              <View style={styles.fieldHalf}>
                <Text style={styles.fieldLabel}>Value</Text>
                <TextInput style={styles.input} value={form.value} onChangeText={(t) => setForm((f) => ({ ...f, value: t }))} keyboardType="decimal-pad" placeholder={form.charge_type === 'percent' ? '5' : '2000'} placeholderTextColor={colors.textMuted} />
              </View>
              <View style={styles.fieldHalf}>
                <Text style={styles.fieldLabel}>Priority</Text>
                <TextInput style={styles.input} value={form.priority} onChangeText={(t) => setForm((f) => ({ ...f, priority: t.replace(/[^0-9]/g, '') }))} keyboardType="number-pad" placeholderTextColor={colors.textMuted} />
              </View>
            </View>
            <View style={styles.formActions}>
              <Button title="Cancel" variant="secondary" onPress={onClose} />
              <Button title={save.isPending ? 'Saving…' : 'Create Rule'} onPress={() => save.mutate()} disabled={save.isPending || !form.name.trim() || !form.value.trim()} />
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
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
  card: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.md, marginTop: spacing.sm,
  },
  cardTitle: { ...typography.bodyStrong, color: colors.text },
  subhead: { ...typography.bodyStrong, fontSize: 13, color: colors.text, marginTop: spacing.md },
  fieldGrid: { flexDirection: 'row', gap: spacing.sm },
  fieldHalf: { flex: 1 },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8, color: colors.text, backgroundColor: colors.background,
  },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  locKey: { ...typography.body, color: colors.text, flex: 1 },
  locInput: { width: 90 },
  ccValue: { ...typography.caption, color: colors.text, width: 70, textAlign: 'right' },
  addMini: { backgroundColor: colors.primary, borderRadius: radius.md, padding: 8 },
  hint: { ...typography.caption, color: colors.textMuted, fontStyle: 'italic', marginTop: 4 },
  saveRow: { marginTop: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primary, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8,
  },
  addBtnText: { color: colors.textOnPrimary, fontWeight: '700', fontSize: 12 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm,
  },
  rowName: { ...typography.bodyStrong, color: colors.text },
  rowSub: { ...typography.caption, color: colors.textMuted },
  rowMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted, marginTop: 2 },
  ruleValue: { ...typography.bodyStrong, color: colors.text },
  countLine: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 6, marginRight: 6, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  chipTextOn: { color: colors.textOnPrimary, fontWeight: '600' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: spacing.md, maxHeight: '90%',
  },
  sheetTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  roleWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm },
});
