import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { formatNaira } from '@/utils/money';
import { buildProductParam } from '@/utils/productUrl';
import { useCart } from '@/features/cart/CartContext';
import { useAuth } from '@/features/auth/AuthContext';
import { useWishlistToggle } from '@/features/wishlist/queries';
import { useProductDeals, useUserPriceLockStatus } from '@/features/deals/queries';
import { useVariantAxisCategories } from './queries';
import type { MarketplaceProduct } from './marketplaceApi';

const PRICE_LOCK_BADGE = require('../../../assets/pricelock-badge.jpg');

/**
 * Mobile port of the web marketplace/MarketplaceProductCard — white image
 * area (contain), deal overlays (Group Buy / Price Lock badges deep-link to
 * the join screens instead of web's modals), stock badge, "From ₦X /unit",
 * supplier count, location + dispatch lines, eye / wishlist / cart actions.
 */
export function MarketplaceCard({
  product,
  accent = colors.primary,
}: {
  product: MarketplaceProduct;
  accent?: string;
}) {
  const router = useRouter();
  const { session } = useAuth();
  const { addToCart } = useCart();
  const wishlist = useWishlistToggle(session?.user.id);
  const [adding, setAdding] = useState(false);
  const img = product.images[0];
  const canBuy = !!product.cheapest_vendor_product_id && product.display_price != null;

  const deals = useProductDeals(product.id);
  const groupBuy = deals.data?.groupBuys?.[0];
  const priceLock = deals.data?.priceLocks?.[0];
  const priceLockIds = useMemo(
    () => (deals.data?.priceLocks ?? []).map((pl: any) => pl.id),
    [deals.data?.priceLocks],
  );
  const priceLockStatuses = useUserPriceLockStatus(session?.user.id, priceLockIds);
  const priceLockStatus = priceLock ? priceLockStatuses.data?.[priceLock.id] ?? 'not_joined' : 'not_joined';

  // Web parity: spec-sensitive products (variant-axis categories) defer the
  // cart button to the detail page so the buyer picks options first.
  const { data: axisMap } = useVariantAxisCategories();
  const optionLabels: string[] = useMemo(() => {
    const map = axisMap?.byCategoryId || {};
    const ids = [product.subcategory_id, product.category_id].filter(Boolean) as string[];
    for (const id of ids) {
      if (map[id]?.length) return map[id];
    }
    return [];
  }, [axisMap, product.subcategory_id, product.category_id]);
  const requiresOptions = optionLabels.length > 0;

  const openProduct = () => router.push(`/product/${buildProductParam(product)}` as any);

  const add = async () => {
    if (requiresOptions) {
      Alert.alert(
        'Choose options to continue',
        `${product.name} needs: ${optionLabels.join(', ')}`,
      );
      openProduct();
      return;
    }
    if (!canBuy || adding) return;
    setAdding(true);
    const ok = await addToCart({
      vendor_product_id: product.cheapest_vendor_product_id!,
      unified_product_id: product.id,
      name: product.name,
      price: product.display_price!,
      image: img ?? null,
      vendor_id: product.cheapest_vendor_id,
      category: product.subcategory_name ?? product.category_name ?? null,
    });
    setAdding(false);
    if (ok) Alert.alert('Added to cart', product.name);
  };

  const toggleWishlist = () => {
    wishlist.toggle.mutate(
      { productId: product.id, vendorProductId: null, productType: 'individual' },
      {
        onError: () =>
          Alert.alert('Save failed', 'Sign in to save products to your list.'),
      },
    );
  };

  const saved = wishlist.isSaved(product.id, null);

  return (
    <View style={styles.card}>
      <Pressable onPress={openProduct} style={({ pressed }) => pressed && { opacity: 0.85 }}>
        <View style={styles.imgWrap}>
          {img ? (
            <Image source={{ uri: img }} style={styles.img} contentFit="contain" transition={150} />
          ) : (
            <View style={[styles.img, styles.imgFallback]}>
              <Ionicons name="cube-outline" size={30} color={colors.textFaint} />
            </View>
          )}

          {/* Deal overlays — top left, deep-link to join flows (web parity) */}
          {(groupBuy || priceLock) && (
            <View style={styles.dealBadges}>
              {groupBuy && (
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    router.push(`/deals/join/group-buy/${groupBuy.id}` as any);
                  }}
                  style={styles.groupBuyBadge}
                  accessibilityLabel="Join Group Buy"
                >
                  <Ionicons name="people" size={10} color="#FFFFFF" />
                  <Text style={styles.groupBuyText}>Group Buy</Text>
                </Pressable>
              )}
              {priceLock && (
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    router.push(`/deals/join/price-lock/${priceLock.id}` as any);
                  }}
                  accessibilityLabel={
                    priceLockStatus === 'fully_paid'
                      ? 'Price Locked'
                      : priceLockStatus === 'pending' || priceLockStatus === 'deposit_paid'
                        ? 'Resume Payment'
                        : 'Lock This Price'
                  }
                >
                  <View>
                    <Image source={PRICE_LOCK_BADGE} style={styles.lockBadgeImg} contentFit="cover" />
                    {priceLockStatus === 'fully_paid' && (
                      <View style={[styles.lockOverlay, { backgroundColor: 'rgba(0,80,40,0.55)' }]}>
                        <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                      </View>
                    )}
                    {(priceLockStatus === 'pending' || priceLockStatus === 'deposit_paid') && (
                      <View style={[styles.lockOverlay, { backgroundColor: 'rgba(146,90,10,0.5)' }]}>
                        <Ionicons name="time" size={18} color="#FFFFFF" />
                      </View>
                    )}
                  </View>
                </Pressable>
              )}
            </View>
          )}
        </View>
        <View style={styles.body}>
          <View style={styles.nameRow}>
            <Text numberOfLines={2} style={styles.name}>
              {product.name}
            </Text>
            <View
              style={[
                styles.stockBadge,
                { backgroundColor: product.in_stock ? '#22C55E' : '#EF4444' },
              ]}
            >
              <Text style={styles.stockText}>{product.in_stock ? 'In Stock' : 'Out of Stock'}</Text>
            </View>
          </View>
          {(product.subcategory_name || product.category_name) && (
            <Text numberOfLines={1} style={styles.sub}>
              {product.subcategory_name ?? product.category_name}
            </Text>
          )}
          {product.display_price != null ? (
            <Text style={[styles.price, { color: accent }]}>
              {product.vendor_count > 1 ? 'From ' : ''}
              {formatNaira(product.display_price)}
              {!!product.price_unit && product.price_unit !== 'unit' && (
                <Text style={styles.priceUnit}>/{product.price_unit}</Text>
              )}
            </Text>
          ) : (
            <Text style={[styles.price, { color: accent }]}>Price on request</Text>
          )}
          {product.vendor_count > 1 && (
            <Text style={styles.meta}>Available from {product.vendor_count} suppliers</Text>
          )}
          {product.cities.length > 0 && (
            <View style={styles.cityRow}>
              <Ionicons name="location-outline" size={12} color={colors.textMuted} />
              <Text numberOfLines={1} style={styles.cityText}>
                {product.cities.slice(0, 2).join(', ')}
                {product.cities.length > 2 ? ` +${product.cities.length - 2}` : ''}
              </Text>
            </View>
          )}
          {product.dispatch_window && (
            <View style={styles.cityRow}>
              <Ionicons name="car-outline" size={12} color={colors.textMuted} />
              <Text numberOfLines={1} style={styles.cityText}>
                Supplier dispatch: {product.dispatch_window.label}
              </Text>
            </View>
          )}
        </View>
      </Pressable>
      <View style={styles.actions}>
        <Pressable
          onPress={openProduct}
          style={({ pressed }) => [
            styles.actionBtn,
            styles.actionOutline,
            { borderColor: accent },
            pressed && { opacity: 0.7 },
          ]}
          accessibilityLabel="View details"
        >
          <Ionicons name="eye-outline" size={17} color={accent} />
        </Pressable>
        <Pressable
          onPress={toggleWishlist}
          style={({ pressed }) => [
            styles.actionBtn,
            styles.actionOutline,
            { borderColor: accent },
            pressed && { opacity: 0.7 },
          ]}
          accessibilityLabel={saved ? 'Remove from saved' : 'Save product'}
        >
          <Ionicons name={saved ? 'heart' : 'heart-outline'} size={17} color={accent} />
        </Pressable>
        <Pressable
          onPress={add}
          disabled={(!canBuy && !requiresOptions) || adding}
          style={({ pressed }) => [
            styles.actionBtn,
            styles.actionFill,
            { backgroundColor: canBuy || requiresOptions ? accent : colors.border },
            pressed && { opacity: 0.85 },
          ]}
          accessibilityLabel="Add to cart"
        >
          {adding ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons name="cart-outline" size={17} color="#FFFFFF" />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    overflow: 'hidden',
    ...shadows.card,
  },
  imgWrap: {
    height: 160,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.sm,
  },
  img: { width: '100%', height: '100%' },
  imgFallback: { alignItems: 'center', justifyContent: 'center' },
  dealBadges: { position: 'absolute', top: 6, left: 6, gap: 6 },
  groupBuyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  groupBuyText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  lockBadgeImg: { width: 64, height: 44, borderRadius: radius.sm },
  lockOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: spacing.sm, paddingBottom: spacing.xs, flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  name: { ...typography.caption, color: colors.text, fontWeight: '600', flex: 1, minHeight: 34 },
  stockBadge: { borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2 },
  stockText: { fontSize: 9, color: '#FFFFFF', fontWeight: '700' },
  sub: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  price: { ...typography.bodyStrong, marginTop: 6 },
  priceUnit: { ...typography.micro, color: colors.textMuted, fontWeight: '500' },
  meta: { ...typography.micro, color: colors.textMuted, marginTop: 3 },
  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3 },
  cityText: { ...typography.micro, color: colors.textMuted, flexShrink: 1 },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
  },
  actionBtn: {
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionOutline: { width: 42, borderWidth: 1 },
  actionFill: { flex: 1 },
});
