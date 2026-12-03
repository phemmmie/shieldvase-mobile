import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Link, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useCategories } from '@/features/catalog/queries';
import type { Category } from '@/features/catalog/api';
import { CONTENT_MAX_WIDTH } from '@/components/Responsive';
import { colors, radius, spacing, typography } from '@/theme';

// Port of the web MainNavbar (components/navigation/MainNavbar.tsx): the
// dark-navy category rail rendered under the header on every page. Same
// behaviours — DB-driven items, per-category icons, snap scrolling, an
// active item (white text + tinted pill + red underline), skeleton pills
// while loading, and a right-edge fade signalling more items.

// Lucide → Ionicons map for web's per-main-category defaults
// (useNavigationCategories.defaultCategoryIcons) plus common metadata.icon
// overrides. Keys are lowercased — matched against a normalised slug/name.
const CATEGORY_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  construction: 'construct-outline',
  hardhat: 'construct-outline',
  polymers: 'cube-outline',
  package: 'cube-outline',
  chemicals: 'flask-outline',
  flaskconical: 'flask-outline',
  testtube: 'flask-outline',
  energy: 'flash-outline',
  fuel: 'flash-outline',
  zap: 'flash-outline',
  agriculture: 'leaf-outline',
  wheat: 'leaf-outline',
  leaf: 'leaf-outline',
  sprout: 'leaf-outline',
  building2: 'business-outline',
  factory: 'business-outline',
  truck: 'car-outline',
  wrench: 'build-outline',
  hammer: 'hammer-outline',
  droplet: 'water-outline',
  layers: 'layers-outline',
  shoppingbag: 'bag-outline',
  grid: 'grid-outline',
};

function categoryIcon(c: Category): keyof typeof Ionicons.glyphMap {
  const meta = c.metadata?.icon as string | undefined;
  const key = (meta ?? c.main_category ?? c.slug)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return CATEGORY_ICONS[key] ?? 'cube-outline';
}

function SkeletonRail({ pad }: { pad: number }) {
  return (
    <View style={[styles.rail, { paddingHorizontal: pad, columnGap: spacing.sm }]}>
      {[72, 96, 64, 88, 76].map((w, i) => (
        <View key={i} style={[styles.skeleton, { width: w }]} />
      ))}
    </View>
  );
}

export function CategoryNavBar({ activeSlug }: { activeSlug?: string }) {
  const categories = useCategories();
  const pathname = usePathname();
  const { width } = useWindowDimensions();

  // Wide screens: centre the rail inside the content column, like web's
  // lg:justify-between on max-w-7xl.
  const railPad = Math.max((width - CONTENT_MAX_WIDTH) / 2 + spacing.md, spacing.md);

  // Active item: explicit prop wins; otherwise derive from /category/[slug].
  const derived = pathname.match(/^\/category\/([^/?#]+)/)?.[1];
  const active = activeSlug ?? (derived ? decodeURIComponent(derived) : undefined);

  const items = categories.data ?? [];

  return (
    <View style={styles.nav}>
      {categories.isLoading ? (
        <SkeletonRail pad={railPad} />
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          scrollEventThrottle={16}
          contentContainerStyle={[styles.rail, { paddingHorizontal: railPad }]}
        >
          {items.map((c) => {
            const isActive = c.slug === active;
            return (
              <Link key={c.id} href={`/category/${c.slug}`} asChild>
                <Pressable
                  onPress={() => Haptics.selectionAsync()}
                  style={({ pressed }) => [
                    styles.item,
                    isActive && styles.itemActive,
                    pressed && { opacity: 0.75 },
                  ]}
                  accessibilityRole="link"
                  accessibilityLabel={c.name}
                  accessibilityState={{ selected: isActive }}
                  hitSlop={4}
                >
                  <Ionicons
                    name={categoryIcon(c)}
                    size={15}
                    color={isActive ? '#FFFFFF' : 'rgba(255,255,255,0.75)'}
                  />
                  <Text
                    style={[styles.itemText, isActive && styles.itemTextActive]}
                    numberOfLines={1}
                  >
                    {c.name}
                  </Text>
                  {/* Web's red after: underline on the active item */}
                  <View style={[styles.underline, isActive && styles.underlineOn]} />
                </Pressable>
              </Link>
            );
          })}
        </ScrollView>
      )}
      {/* Right-edge fade — signals the rail scrolls */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(26,31,44,0)', 'rgba(26,31,44,1)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.fade}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { backgroundColor: colors.navy },
  rail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    minHeight: 44,
  },
  skeleton: {
    height: 26,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  fade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: 40,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingTop: 7,
    paddingBottom: 9,
    borderRadius: radius.sm,
    minHeight: 36,
  },
  itemActive: { backgroundColor: 'rgba(255,255,255,0.10)' },
  itemText: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '500',
  },
  itemTextActive: { color: '#FFFFFF', fontWeight: '600' },
  underline: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'transparent',
  },
  underlineOn: { backgroundColor: '#C8102E' },
});
