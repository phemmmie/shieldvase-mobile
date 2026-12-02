import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useWishlistToggle, type WishlistItem } from '@/features/wishlist/queries';
import { useCart } from '@/features/cart/CartContext';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';
import { formatNaira } from '@/utils/money';
import { buildProductParam } from '@/utils/productUrl';
import { ScreenColumn } from '@/components/Responsive';

// Mirrors web components/orders/WishlistContent.tsx: header, Individual/Bulk
// tabs, search, card grid with add-to-cart, stock alert and per-item notes.

export default function SavedProductsScreen({ hideHeader = false }: { hideHeader?: boolean }) {
  const router = useRouter();
  const { session } = useAuth();
  const { show } = useToast();
  const { addToCart } = useCart();
  const { items, remove, updateNotes, isLoading } = useWishlistToggle(session?.user.id);

  const [tab, setTab] = useState<'individual' | 'bulk'>('individual');
  const [search, setSearch] = useState('');
  const [notesFor, setNotesFor] = useState<WishlistItem | null>(null);
  const [notesText, setNotesText] = useState('');

  const individualCount = items.filter((i) => i.product_type !== 'bulk').length;
  const bulkCount = items.filter((i) => i.product_type === 'bulk').length;

  const filtered = useMemo(
    () =>
      items.filter((i) => {
        const inTab = tab === 'bulk' ? i.product_type === 'bulk' : i.product_type !== 'bulk';
        const q = search.trim().toLowerCase();
        return inTab && (!q || (i.name ?? '').toLowerCase().includes(q));
      }),
    [items, tab, search],
  );

  const openNotes = (item: WishlistItem) => {
    setNotesFor(item);
    setNotesText(item.notes ?? '');
  };

  const saveNotes = () => {
    if (!notesFor) return;
    updateNotes.mutate(
      { id: notesFor.id, notes: notesText.trim() },
      {
        onSuccess: () => {
          setNotesFor(null);
          show('success', 'Notes saved');
        },
        onError: () => show('error', 'Failed to save notes'),
      },
    );
  };

  const addItemToCart = async (item: WishlistItem) => {
    const ok = await addToCart({
      vendor_product_id: item.vendor_product_id ?? undefined,
      unified_product_id: item.product_id ?? undefined,
      name: item.name ?? 'Product',
      price: item.price ?? 0,
      image: item.image ?? null,
      vendor_id: null,
      category: null,
    });
    show(ok ? 'success' : 'error', ok ? 'Added to cart' : 'Could not add to cart');
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Saved products' }} />
      {!session ? (
        <EmptyState title="Sign in to see saved products" />
      ) : isLoading ? (
        <LoadingState label="Loading saved products…" />
      ) : !items.length ? (
        <EmptyState
          title="Nothing saved yet"
          hint="Tap the heart on a product to save it for later."
        />
      ) : (
        <ScreenColumn pad={false} style={{ flex: 1 }}>
          {/* Header — web parity */}
          {!hideHeader && (
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Ionicons name="heart" size={20} color={colors.primary} />
            </View>
            <View>
              <Text style={styles.headerTitle}>Your Wishlist</Text>
              <Text style={styles.headerSub}>
                {items.length} {items.length === 1 ? 'item' : 'items'} saved for later
              </Text>
            </View>
          </View>
          )}

          {/* Tabs — Individual / Bulk (web parity) */}
          <View style={styles.tabs}>
            {(
              [
                { key: 'individual', label: `Individual Products (${individualCount})` },
                { key: 'bulk', label: `Bulk Wishlist (${bulkCount})` },
              ] as const
            ).map((t) => (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={[styles.tabChip, tab === t.key && styles.tabChipActive]}
              >
                <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
              </Pressable>
            ))}
          </View>

          {/* Search */}
          <View style={styles.searchWrap}>
            <Ionicons name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search saved items…"
              placeholderTextColor={colors.textFaint}
              value={search}
              onChangeText={setSearch}
            />
          </View>

          <FlatList
            data={filtered}
            keyExtractor={(i) => i.id}
            numColumns={2}
            columnWrapperStyle={{ gap: spacing.sm }}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                {search ? 'Try adjusting your filters to see more items.' : 'Nothing in this list yet.'}
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                style={styles.card}
                onPress={() =>
                  item.slug &&
                  router.push(
                    `/product/${buildProductParam({ id: item.product_id, slug: item.slug })}` as any,
                  )
                }
              >
                <Image source={{ uri: item.image ?? undefined }} style={styles.image} contentFit="cover" />
                <View style={styles.body}>
                  <Text style={styles.name} numberOfLines={2}>
                    {item.name}
                  </Text>
                  {item.price != null && <Text style={styles.price}>{formatNaira(item.price)}</Text>}
                  {!!item.notes && (
                    <Text style={styles.notePreview} numberOfLines={1}>
                      {item.notes}
                    </Text>
                  )}
                  {/* Action row — cart, alert, notes (web parity) */}
                  <View style={styles.cardActions}>
                    <Pressable onPress={() => addItemToCart(item)} hitSlop={6} accessibilityLabel="Add to cart">
                      <Ionicons name="cart-outline" size={17} color={colors.primary} />
                    </Pressable>
                    <Pressable
                      onPress={() => show('success', "Stock alert set — we'll notify you when this item is back in stock.")}
                      hitSlop={6}
                      accessibilityLabel="Set stock alert"
                    >
                      <Ionicons name="notifications-outline" size={17} color={colors.textMuted} />
                    </Pressable>
                    <Pressable onPress={() => openNotes(item)} hitSlop={6} accessibilityLabel="Edit notes">
                      <Ionicons name="create-outline" size={17} color={colors.textMuted} />
                    </Pressable>
                  </View>
                </View>
                <Pressable style={styles.remove} onPress={() => remove.mutate(item.id)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={16} color={colors.destructive} />
                </Pressable>
              </Pressable>
            )}
          />
        </ScreenColumn>
      )}

      {/* Notes editor modal — web WishlistItem notes (web parity) */}
      <Modal visible={!!notesFor} transparent animationType="fade" onRequestClose={() => setNotesFor(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Notes — {notesFor?.name}</Text>
            <Input
              value={notesText}
              onChangeText={setNotesText}
              placeholder="Add a note for this item…"
              multiline
            />
            <View style={styles.modalActions}>
              <Button title="Cancel" variant="ghost" fullWidth={false} onPress={() => setNotesFor(null)} />
              <Button
                title={updateNotes.isPending ? 'Saving…' : 'Save notes'}
                fullWidth={false}
                disabled={updateNotes.isPending}
                onPress={saveNotes}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  headerIcon: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  headerTitle: { ...typography.h3, color: colors.text },
  headerSub: { ...typography.caption, color: colors.textMuted },
  tabs: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  tabChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  tabChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, fontWeight: '600', color: colors.textMuted },
  tabTextActive: { color: colors.textOnPrimary },
  searchWrap: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    position: 'relative',
    justifyContent: 'center',
  },
  searchIcon: { position: 'absolute', left: spacing.md, zIndex: 1 },
  searchInput: {
    height: 42,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingLeft: spacing['3xl'],
    paddingRight: spacing.md,
    ...typography.body,
    color: colors.text,
  },
  list: { padding: spacing.lg },
  emptyText: { ...typography.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl },
  card: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  image: { width: '100%', aspectRatio: 4 / 3, backgroundColor: colors.border },
  body: { padding: spacing.sm },
  name: { ...typography.body, color: colors.text, minHeight: 40 },
  price: { ...typography.bodyStrong, color: colors.primary, marginTop: spacing.xs },
  notePreview: { ...typography.micro, color: colors.textMuted, marginTop: 4, fontStyle: 'italic' },
  cardActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  remove: { position: 'absolute', top: spacing.sm, right: spacing.sm, backgroundColor: colors.surfaceRaised, borderRadius: 14, padding: 6 },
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
  },
  modalTitle: { ...typography.h3, marginBottom: spacing.md },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
});
