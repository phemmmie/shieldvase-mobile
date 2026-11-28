import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: components/agriculture/FeaturedProductsTable.tsx + TableFilters
// + RequirementsModal — city/brand filters, a product table, and a
// buy/sell "requirements" modal that acknowledges the request (the web
// version has no backend call either).
export interface LandedProduct {
  name: string;
  subCategory: string;
  price: string;
  quantity: number;
  city: string;
  brand: string;
}

const DEFAULT_PRODUCTS: LandedProduct[] = [
  { name: 'Rubber products', subCategory: 'Seals', price: '-', quantity: 0, city: 'Ibadan', brand: 'Seals' },
  { name: 'Rubber products', subCategory: 'Gaskets', price: '-', quantity: 0, city: 'Kano', brand: 'Gaskets' },
  { name: 'Foam materials', subCategory: 'Polystyrene', price: '-', quantity: 0, city: 'Ogun State', brand: 'Polystyrene' },
  { name: 'Biodegradable polymers', subCategory: 'Biodegradable polymers', price: '-', quantity: 0, city: 'Lagos', brand: 'Biodegradable polymers' },
];

export function FeaturedProductsTable({ products = DEFAULT_PRODUCTS }: { products?: LandedProduct[] }) {
  const { show } = useToast();
  const [city, setCity] = useState('All Cities');
  const [brand, setBrand] = useState('All Brands');
  const [modal, setModal] = useState<{ type: 'buy' | 'sell'; product: LandedProduct } | null>(null);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [quantity, setQuantity] = useState('');
  const [location, setLocation] = useState('');

  const cities = useMemo(() => ['All Cities', ...new Set(products.map((p) => p.city))], [products]);
  const brands = useMemo(() => ['All Brands', ...new Set(products.map((p) => p.brand))], [products]);
  const filtered = useMemo(
    () =>
      products.filter(
        (p) =>
          (city === 'All Cities' || p.city === city) &&
          (brand === 'All Brands' || p.brand === brand),
      ),
    [products, city, brand],
  );

  const submitRequirement = () => {
    setModal(null);
    setName('');
    setContact('');
    setQuantity('');
    setLocation('');
    show('success', 'Your requirements have been received. Our team will reach out shortly.');
  };

  return (
    <View>
      <Text style={styles.heading}>Featured Products</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
        {cities.map((c) => (
          <Pressable
            key={c}
            style={[styles.chip, city === c && styles.chipActive]}
            onPress={() => setCity(c)}
          >
            <Text style={[styles.chipText, city === c && styles.chipTextActive]}>{c}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
        {brands.map((b) => (
          <Pressable
            key={b}
            style={[styles.chip, brand === b && styles.chipActive]}
            onPress={() => setBrand(b)}
          >
            <Text style={[styles.chipText, brand === b && styles.chipTextActive]}>{b}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.tableCard}>
        {filtered.map((p, i) => (
          <View key={`${p.subCategory}-${i}`} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowName}>{p.name}</Text>
              <Text style={styles.rowSub}>{p.subCategory}</Text>
              <Text style={styles.rowMeta}>
                {p.city} · {p.brand}
              </Text>
            </View>
            <View style={styles.rowActions}>
              <Pressable style={styles.buyBtn} onPress={() => setModal({ type: 'buy', product: p })}>
                <Text style={styles.buyBtnText}>Buy</Text>
              </Pressable>
              <Pressable style={styles.sellBtn} onPress={() => setModal({ type: 'sell', product: p })}>
                <Text style={styles.sellBtnText}>Sell</Text>
              </Pressable>
            </View>
          </View>
        ))}
        {filtered.length === 0 && (
          <Text style={styles.empty}>No products match these filters.</Text>
        )}
      </View>

      <Modal visible={!!modal} transparent animationType="fade" onRequestClose={() => setModal(null)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {modal?.type === 'buy' ? 'Request to Buy' : 'Offer to Sell'}
              </Text>
              <Pressable onPress={() => setModal(null)} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </Pressable>
            </View>
            {modal && (
              <Text style={styles.modalProduct}>
                {modal.product.name} — {modal.product.subCategory}
              </Text>
            )}
            <Field label="Your name" value={name} onChange={setName} />
            <Field label="Phone or email" value={contact} onChange={setContact} />
            <Field label="Quantity" value={quantity} onChange={setQuantity} numeric />
            <Field label="Location" value={location} onChange={setLocation} />
            <Pressable style={styles.submitBtn} onPress={submitRequirement}>
              <Text style={styles.submitBtnText}>Submit requirements</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  numeric,
}: {
  label: string;
  value: string;
  onChange: (t: string) => void;
  numeric?: boolean;
}) {
  return (
    <View style={{ marginTop: spacing.sm }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.fieldInput}
        value={value}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={colors.textFaint}
        keyboardType={numeric ? 'numeric' : 'default'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { ...typography.h2, color: colors.text, marginBottom: spacing.sm },
  filters: { marginBottom: spacing.sm },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginRight: spacing.sm,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextActive: { color: colors.textOnPrimary },
  tableCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  rowName: { ...typography.bodyStrong, color: colors.text },
  rowSub: { ...typography.body, color: colors.textMuted },
  rowMeta: { ...typography.caption, color: colors.textFaint, marginTop: 2 },
  rowActions: { flexDirection: 'row', gap: spacing.xs },
  buyBtn: {
    backgroundColor: '#E31B23',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  buyBtnText: { ...typography.caption, color: colors.textOnPrimary, fontWeight: '600' },
  sellBtn: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  sellBtnText: { ...typography.caption, color: colors.text },
  empty: { ...typography.body, color: colors.textMuted, padding: spacing.lg, textAlign: 'center' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.md,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { ...typography.h3, color: colors.text },
  modalProduct: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginBottom: 4 },
  fieldInput: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  submitBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    marginTop: spacing.md,
  },
  submitBtnText: { ...typography.bodyStrong, color: colors.textOnPrimary },
});
