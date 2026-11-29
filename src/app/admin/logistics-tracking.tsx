import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { ChipRow, SearchInput, StatusPill } from '@/features/admin/payments';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/logistics/LogisticsTrackingPage.tsx — the web page
// itself ships placeholder data (DeliveryList mock rows, empty map token), so
// this port keeps the same mock deliveries and filter set.

interface Delivery {
  id: string;
  orderId: string;
  customer: string;
  vendor: string;
  rider: string;
  partner: string;
  status: string;
  eta: string;
}

const MOCK_DELIVERIES: Delivery[] = [
  {
    id: '1',
    orderId: 'ORD-001',
    customer: 'John Doe',
    vendor: 'MetalCorp Inc',
    rider: 'Mike Smith',
    partner: 'FastTrack Logistics',
    status: 'in_transit',
    eta: '30 mins',
  },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'picking_up', label: 'Picking Up' },
  { value: 'in_transit', label: 'In Transit' },
  { value: 'near_destination', label: 'Near Destination' },
  { value: 'delivered', label: 'Delivered' },
] as const;

const PARTNER_OPTIONS = [
  { value: 'all', label: 'All partners' },
  { value: 'FastTrack Logistics', label: 'FastTrack Logistics' },
  { value: 'SpeedDelivery Ltd', label: 'SpeedDelivery Ltd' },
  { value: 'Metro Couriers', label: 'Metro Couriers' },
  { value: 'Northern Express', label: 'Northern Express' },
  { value: 'Eastern Routes Logistics', label: 'Eastern Routes Logistics' },
] as const;

const STATUS_COLORS: Record<string, string> = {
  picking_up: '#B45309',
  in_transit: '#2563EB',
  near_destination: '#7C3AED',
  delivered: '#16A34A',
};

const statusLabel = (s: string) => s.replace(/_/g, ' ');

export default function LogisticsTrackingScreen() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('all');
  const [partner, setPartner] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MOCK_DELIVERIES.filter(
      (d) =>
        (status === 'all' || d.status === status) &&
        (partner === 'all' || d.partner === partner) &&
        (!q ||
          d.orderId.toLowerCase().includes(q) ||
          d.customer.toLowerCase().includes(q) ||
          d.vendor.toLowerCase().includes(q) ||
          d.rider.toLowerCase().includes(q)),
    );
  }, [search, status, partner]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Delivery Tracking' }} />
      <Text style={styles.title}>Delivery Tracking</Text>
      <Text style={styles.subtitle}>
        {"Live delivery overview. Mock data — map view isn't available on mobile yet."}
      </Text>

      <SearchInput value={search} onChange={setSearch} placeholder="Search deliveries…" />
      <ChipRow options={STATUS_OPTIONS as any} value={status} onChange={setStatus} />
      <ChipRow options={PARTNER_OPTIONS as any} value={partner} onChange={setPartner} />

      {filtered.length === 0 ? (
        <Text style={styles.empty}>No deliveries match the current filters.</Text>
      ) : (
        filtered.map((d) => (
          <View key={d.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.orderId}>{d.orderId}</Text>
              <StatusPill label={statusLabel(d.status)} color={STATUS_COLORS[d.status] ?? colors.textMuted} />
            </View>
            <Text style={styles.line}>Customer: {d.customer}</Text>
            <Text style={styles.line}>Vendor: {d.vendor}</Text>
            <Text style={styles.line}>Rider: {d.rider} · {d.partner}</Text>
            <Text style={styles.eta}>ETA: {d.eta}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  orderId: { ...typography.body, fontWeight: '700', color: colors.text },
  line: { ...typography.caption, color: colors.textMuted, marginBottom: 2 },
  eta: { ...typography.caption, color: colors.primary, fontWeight: '600', marginTop: spacing.xs },
});
