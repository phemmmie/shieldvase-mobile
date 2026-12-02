import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/LocationOptimisation.tsx — vendor_match_events +
// geocode_events + vendor geo coverage KPIs, state coverage/gap analysis,
// and system_settings keys geocoding / location_matching / routing.
// Map view stays web-side (mobile shows the underlying state tables).

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '—');
const TABS = ['overview', 'coverage', 'insights', 'settings'] as const;

const useSetting = (key: string) =>
  useQuery({
    queryKey: ['admin', 'system_settings', key],
    queryFn: async () => {
      const { data, error } = await supabase.from('system_settings').select('value').eq('key', key).maybeSingle();
      if (error) throw error;
      return (data?.value ?? {}) as any;
    },
  });

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiValue}>{value}</Text>
      {hint ? <Text style={styles.kpiHint}>{hint}</Text> : null}
    </View>
  );
}

function ChipPicker({ options, current, onPick }: { options: string[]; current: string; onPick: (v: string) => void }) {
  return (
    <View style={styles.chipWrap}>
      {options.map((o) => (
        <Pressable key={o} style={[styles.chip, current === o && styles.chipOn]} onPress={() => onPick(o)}>
          <Text style={[styles.chipText, current === o && styles.chipTextOn]}>{o}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function LocationOptimisationScreen() {
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]>('overview');

  const events = useQuery({
    queryKey: ['admin', 'vendor_match_events'],
    queryFn: async () => {
      const { data, error } = await (supabase.from as any)('vendor_match_events').select('*').order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });
  const geoEvents = useQuery({
    queryKey: ['admin', 'geocode_events_stats'],
    queryFn: async () => {
      const { data, error } = await (supabase.from as any)('geocode_events').select('success, provider, source, latency_ms').order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });
  const vendors = useQuery({
    queryKey: ['admin', 'vendor_geo_coverage'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('vendor_profiles')
        .select('user_id, vendor_id, business_name, city, state, country, latitude, longitude, location_verified, geocode_provider, verification_status')
        .limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });
  const geoCfg = useSetting('geocoding');
  const matchCfg = useSetting('location_matching');
  const routingCfg = useSetting('routing');

  const [geoForm, setGeoForm] = useState<any>(null);
  const [matchForm, setMatchForm] = useState<any>(null);
  const [routingForm, setRoutingForm] = useState<any>(null);
  const [apiKeyName, setApiKeyName] = useState('');

  const geo = geoForm ?? { pipeline: geoCfg.data?.pipeline ?? 'internal', provider: geoCfg.data?.provider ?? 'internal', fallback: geoCfg.data?.fallback ?? 'internal' };
  const match = matchForm ?? {
    enabled: matchCfg.data?.enabled ?? true,
    radius_ladder_km: matchCfg.data?.radius_ladder_km ?? [10, 25, 50, 100],
    max_results: matchCfg.data?.max_results ?? 10,
  };
  const routing = routingForm ?? {
    enabled: routingCfg.data?.enabled ?? true,
    provider: routingCfg.data?.provider ?? 'osrm',
    road_factor: routingCfg.data?.road_factor ?? 1.35,
    rerank: routingCfg.data?.rerank ?? false,
    weights: routingCfg.data?.weights ?? { distance: 0.5, price: 0.3, lead_time: 0.2 },
  };

  const saveSettings = useMutation({
    mutationFn: async () => {
      const geoPayload = { ...geo, ...(apiKeyName ? { api_key_secret: apiKeyName } : {}) };
      const up = async (key: string, value: any) => {
        const { data: existing } = await supabase.from('system_settings').select('key').eq('key', key).maybeSingle();
        if (existing) {
          const { error } = await supabase.from('system_settings').update({ value }).eq('key', key);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('system_settings').insert([{ key, value }]);
          if (error) throw error;
        }
      };
      await up('geocoding', geoPayload);
      await up('location_matching', match);
      await up('routing', routing);
    },
    onSuccess: () => {
      ['geocoding', 'location_matching', 'routing'].forEach((k) => queryClient.invalidateQueries({ queryKey: ['admin', 'system_settings', k] }));
      show('success', 'Location optimisation configuration updated');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to save settings'),
  });

  const ev = useMemo(() => events.data ?? [], [events.data]);
  const derived = useMemo(() => {
    const decided = ev.filter((e: any) => e.chosen_vendor_id);
    const accepted = decided.filter((e: any) => e.accepted_recommendation);
    const noMatch = ev.filter((e: any) => !e.candidates || e.candidates.length === 0);
    const avgLatency = ev.length ? Math.round(ev.reduce((s: number, e: any) => s + (e.latency_ms ?? 0), 0) / ev.length) : 0;
    const avgCandidates = ev.length ? (ev.reduce((s: number, e: any) => s + (e.candidates?.length ?? 0), 0) / ev.length).toFixed(1) : '—';
    const geoSuccess = (geoEvents.data ?? []).filter((g: any) => g.success).length;
    const vendorsMissingCoords = (vendors.data ?? []).filter((v: any) => v.latitude == null);
    const vendorStates = new Map<string, number>();
    (vendors.data ?? []).forEach((v: any) => {
      if (v.latitude != null && v.state) vendorStates.set(v.state, (vendorStates.get(v.state) ?? 0) + 1);
    });
    const demandByState = new Map<string, number>();
    ev.forEach((e: any) => {
      if (e.dest_state) demandByState.set(e.dest_state, (demandByState.get(e.dest_state) ?? 0) + 1);
    });
    const gaps = [...demandByState.entries()]
      .map(([state, demand]) => ({ state, demand, depots: vendorStates.get(state) ?? 0 }))
      .filter((g) => g.depots === 0 || g.demand > g.depots * 3)
      .sort((a, b) => b.demand - a.demand);
    const lowConfidence = ev.filter((e: any) => (e.match_confidence ?? 1) < 0.5 && e.candidates?.length);
    return { decided, accepted, noMatch, avgLatency, avgCandidates, geoSuccess, vendorsMissingCoords, vendorStates, demandByState, gaps, lowConfidence };
  }, [ev, geoEvents.data, vendors.data]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Location Optimisation' }} />
      <Text style={styles.title}>Location Optimisation</Text>
      <Text style={styles.subtitle}>Vendor matching coverage, geocoding pipeline and routing config</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar}>
        {TABS.map((t) => (
          <Pressable key={t} style={[styles.tabBtn, tab === t && styles.tabBtnOn]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>{t[0].toUpperCase() + t.slice(1)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === 'overview' && (
        events.isLoading ? (
          <LoadingState label="Loading match events…" />
        ) : (
          <>
            <View style={styles.kpiGrid}>
              <Kpi label="Matches run" value={`${ev.length}`} hint="last 500" />
              <Kpi label="Acceptance" value={pct(derived.accepted.length, derived.decided.length)} hint={`${derived.accepted.length}/${derived.decided.length} picks`} />
              <Kpi label="No-match" value={pct(derived.noMatch.length, ev.length)} hint={`${derived.noMatch.length} sessions`} />
              <Kpi label="Avg latency" value={`${derived.avgLatency}ms`} />
              <Kpi label="Avg candidates" value={`${derived.avgCandidates}`} />
              <Kpi label="Geocode success" value={pct(derived.geoSuccess, (geoEvents.data ?? []).length)} hint={`${(geoEvents.data ?? []).length} lookups`} />
            </View>
            <Text style={styles.sectionHead}>Recent match sessions</Text>
            {ev.length === 0 ? (
              <EmptyState title="No match sessions" hint="Vendor matching runs appear here." />
            ) : (
              ev.slice(0, 25).map((e: any) => (
                <View key={e.id} style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{[e.dest_city, e.dest_state].filter(Boolean).join(', ') || '—'}</Text>
                    <Text style={styles.rowSub}>
                      {e.candidates?.length ?? 0} candidates · {e.chosen_vendor_id ? 'pick made' : 'no pick'} · {e.latency_ms ?? 0}ms · {new Date(e.created_at).toLocaleDateString()}
                    </Text>
                  </View>
                  {e.accepted_recommendation != null && (
                    <View style={[styles.badge, e.accepted_recommendation ? styles.badgeOn : styles.badgeOff]}>
                      <Text style={[styles.badgeText, e.accepted_recommendation ? styles.badgeTextOn : styles.badgeTextOff]}>
                        {e.accepted_recommendation ? 'accepted' : 'overrode'}
                      </Text>
                    </View>
                  )}
                </View>
              ))
            )}
          </>
        )
      )}

      {tab === 'coverage' && (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Depot coverage by state</Text>
            <Text style={styles.cardDesc}>Vendors with coordinates, grouped by state</Text>
            {[...derived.vendorStates.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([state, n]) => (
              <View key={state} style={styles.lineRow}>
                <Text style={styles.lineLabel}>{state}</Text>
                <Text style={styles.lineValue}>{n}</Text>
              </View>
            ))}
            {derived.vendorStates.size === 0 && <Text style={styles.hint}>No located vendors yet.</Text>}
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Demand by destination state</Text>
            {[...derived.demandByState.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([state, n]) => (
              <View key={state} style={styles.lineRow}>
                <Text style={styles.lineLabel}>{state}</Text>
                <Text style={styles.lineValue}>{n}</Text>
              </View>
            ))}
            {derived.demandByState.size === 0 && <Text style={styles.hint}>No demand data yet.</Text>}
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Coverage gaps</Text>
            {derived.gaps.length === 0 ? (
              <Text style={styles.hint}>No gaps detected.</Text>
            ) : (
              derived.gaps.map((g) => (
                <View key={g.state} style={styles.lineRow}>
                  <Text style={styles.lineLabel}>{g.state}</Text>
                  <Text style={styles.lineValue}>{g.demand} requests · {g.depots} depots</Text>
                </View>
              ))
            )}
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Data quality</Text>
            <View style={styles.lineRow}>
              <Text style={styles.lineLabel}>Vendors missing coordinates</Text>
              <Text style={[styles.lineValue, derived.vendorsMissingCoords.length > 0 && { color: colors.destructive }]}>
                {derived.vendorsMissingCoords.length}
              </Text>
            </View>
            {derived.vendorsMissingCoords.slice(0, 8).map((v: any) => (
              <Text key={v.user_id} style={styles.missLine} numberOfLines={1}>
                {v.business_name} ({v.vendor_id ?? 'no-id'}) — {[v.city, v.state].filter(Boolean).join(', ') || 'no location'}
              </Text>
            ))}
          </View>
        </>
      )}

      {tab === 'insights' && (
        <>
          <View style={styles.lineRow}>
            <Text style={styles.lineLabel}>Low-confidence matches (&lt;50%)</Text>
            <Text style={styles.lineValue}>{derived.lowConfidence.length}</Text>
          </View>
          {derived.lowConfidence.length === 0 ? (
            <EmptyState title="No low-confidence sessions" hint="All recent matches had ≥50% confidence." />
          ) : (
            derived.lowConfidence.slice(0, 30).map((e: any) => (
              <View key={e.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{[e.dest_city, e.dest_state].filter(Boolean).join(', ') || '—'}</Text>
                  <Text style={styles.rowSub}>
                    confidence {Math.round((e.match_confidence ?? 0) * 100)}% · {e.candidates?.length ?? 0} candidates · {new Date(e.created_at).toLocaleDateString()}
                  </Text>
                </View>
              </View>
            ))
          )}
        </>
      )}

      {tab === 'settings' && (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Geocoding pipeline</Text>
            <Text style={styles.fieldLabel}>Pipeline</Text>
            <ChipPicker options={['internal', 'external']} current={geo.pipeline} onPick={(v) => setGeoForm({ ...geo, pipeline: v })} />
            {geo.pipeline === 'external' && (
              <>
                <Text style={styles.fieldLabel}>Provider</Text>
                <ChipPicker options={['google', 'mapbox', 'opencage']} current={geo.provider} onPick={(v) => setGeoForm({ ...geo, provider: v })} />
                <Text style={styles.fieldLabel}>API key secret name</Text>
                <TextInput style={styles.input} value={apiKeyName} onChangeText={setApiKeyName} placeholder="e.g. GEOCODE_API_KEY" placeholderTextColor={colors.textMuted} autoCapitalize="none" />
              </>
            )}
            <Text style={styles.fieldLabel}>Fallback provider</Text>
            <ChipPicker options={['internal', 'google', 'mapbox', 'opencage']} current={geo.fallback} onPick={(v) => setGeoForm({ ...geo, fallback: v })} />
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Matching engine</Text>
            <View style={styles.switchRow}>
              <Switch value={match.enabled} onValueChange={(v) => setMatchForm({ ...match, enabled: v })} />
              <Text style={styles.switchLabel}>Enabled</Text>
            </View>
            <Text style={styles.fieldLabel}>Radius ladder (km, comma-separated)</Text>
            <TextInput
              style={styles.input}
              value={match.radius_ladder_km.join(', ')}
              onChangeText={(t) => setMatchForm({ ...match, radius_ladder_km: t.split(',').map((x) => parseFloat(x.trim())).filter((n) => Number.isFinite(n)) })}
              keyboardType="numbers-and-punctuation"
            />
            <Text style={styles.fieldLabel}>Max results</Text>
            <TextInput
              style={styles.input}
              value={`${match.max_results}`}
              onChangeText={(t) => setMatchForm({ ...match, max_results: parseInt(t, 10) || 0 })}
              keyboardType="number-pad"
            />
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Routing &amp; ETA (v2)</Text>
            <View style={styles.switchRow}>
              <Switch value={routing.enabled} onValueChange={(v) => setRoutingForm({ ...routing, enabled: v })} />
              <Text style={styles.switchLabel}>Enabled</Text>
            </View>
            <Text style={styles.fieldLabel}>Provider</Text>
            <ChipPicker options={['osrm', 'google', 'mapbox']} current={routing.provider} onPick={(v) => setRoutingForm({ ...routing, provider: v })} />
            <Text style={styles.fieldLabel}>Road factor</Text>
            <TextInput
              style={styles.input}
              value={`${routing.road_factor}`}
              onChangeText={(t) => setRoutingForm({ ...routing, road_factor: parseFloat(t) || 0 })}
              keyboardType="decimal-pad"
            />
            <View style={styles.switchRow}>
              <Switch value={routing.rerank} onValueChange={(v) => setRoutingForm({ ...routing, rerank: v })} />
              <Text style={styles.switchLabel}>Re-rank matches by ETA</Text>
            </View>
            {routing.rerank && (
              <>
                <Text style={styles.fieldLabel}>Rerank weights</Text>
                {(Object.keys(routing.weights) as ('distance' | 'price' | 'lead_time')[]).map((k) => (
                  <View key={k} style={styles.lineRow}>
                    <Text style={styles.lineLabel}>{k.replace(/_/g, ' ')}</Text>
                    <TextInput
                      style={[styles.input, styles.weightInput]}
                      value={`${routing.weights[k]}`}
                      onChangeText={(t) => setRoutingForm({ ...routing, weights: { ...routing.weights, [k]: parseFloat(t) || 0 } })}
                      keyboardType="decimal-pad"
                    />
                  </View>
                ))}
              </>
            )}
          </View>
          <View style={{ marginTop: spacing.md }}>
            <Button title={saveSettings.isPending ? 'Saving…' : 'Save configuration'} onPress={() => saveSettings.mutate()} disabled={saveSettings.isPending} />
          </View>
        </>
      )}
    </ScrollView>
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
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  kpi: {
    flexGrow: 1, flexBasis: '30%',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm,
  },
  kpiLabel: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  kpiValue: { ...typography.h3, fontSize: 18, color: colors.text, marginTop: 2 },
  kpiHint: { ...typography.caption, fontSize: 10, color: colors.textMuted, marginTop: 2 },
  sectionHead: { ...typography.bodyStrong, color: colors.text, marginTop: spacing.md, marginBottom: 4 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm,
  },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  rowSub: { ...typography.caption, color: colors.textMuted },
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  badgeOn: { backgroundColor: colors.successSoft },
  badgeOff: { backgroundColor: colors.border },
  badgeText: { ...typography.caption, fontSize: 11, fontWeight: '700' },
  badgeTextOn: { color: colors.success },
  badgeTextOff: { color: colors.textMuted },
  card: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.md, marginTop: spacing.sm,
  },
  cardTitle: { ...typography.bodyStrong, color: colors.text },
  cardDesc: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  lineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, gap: spacing.sm },
  lineLabel: { ...typography.body, color: colors.text, flex: 1 },
  lineValue: { ...typography.bodyStrong, color: colors.text },
  missLine: { ...typography.caption, fontSize: 11, color: colors.textMuted, paddingVertical: 2 },
  hint: { ...typography.caption, color: colors.textMuted, fontStyle: 'italic', marginTop: 4 },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8, color: colors.text, backgroundColor: colors.background,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 6, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  chipTextOn: { color: colors.textOnPrimary, fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  switchLabel: { ...typography.body, color: colors.text },
  weightInput: { width: 80, textAlign: 'right' },
});
