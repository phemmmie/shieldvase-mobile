import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { colors, radius, spacing, typography } from '@/theme';

/**
 * Mobile port of web components/search/CrossCategorySearch.tsx.
 * Shown in the empty state of Construction / Polymers when the search term
 * matches products in OTHER marketplace categories — each result links to
 * that category page carrying the same ?search= term.
 */

interface CategoryResult {
  category: string;
  count: number;
  slug: string;
  label: string;
  products: string[];
}

const useParentCategories = () =>
  useQuery({
    queryKey: ['parent-categories-for-search'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, slug, main_category')
        .is('parent_id', null)
        .eq('is_active', true);
      if (error) throw error;
      return (data ?? []) as { id: string; name: string; slug: string; main_category: string | null }[];
    },
    staleTime: 10 * 60 * 1000,
  });

const useCrossCategorySearch = (searchTerm: string, currentCategory: string) => {
  const parentCategories = useParentCategories();

  return useQuery({
    queryKey: ['cross-category-search', searchTerm, currentCategory],
    enabled: searchTerm.length >= 2 && !!parentCategories.data,
    queryFn: async () => {
      const { data: unifiedProducts, error } = await supabase
        .from('unified_products')
        .select(
          `id, name, category_id,
           categories:categories!unified_products_category_id_fkey (id, name, slug, main_category)`,
        )
        .ilike('name', `%${searchTerm}%`)
        .eq('status', 'active')
        .limit(50);

      if (error) {
        console.error('Cross-category search error:', error);
        return [] as CategoryResult[];
      }

      const categoryMap: Record<string, { count: number; name: string; slug: string; products: string[] }> = {};
      (unifiedProducts ?? []).forEach((product: any) => {
        const mainCategory = product.categories?.main_category;
        const productName = product.name;

        if (mainCategory && mainCategory.toLowerCase() !== currentCategory.toLowerCase()) {
          const parentCat = parentCategories.data?.find((c) => c.main_category === mainCategory);
          if (parentCat) {
            if (!categoryMap[mainCategory]) {
              categoryMap[mainCategory] = { count: 0, name: parentCat.name, slug: parentCat.slug, products: [] };
            }
            categoryMap[mainCategory].count += 1;
            if (categoryMap[mainCategory].products.length < 3 && productName) {
              categoryMap[mainCategory].products.push(productName);
            }
          }
        }
      });

      return Object.entries(categoryMap).map(([category, data]) => ({
        category,
        count: data.count,
        slug: data.slug,
        label: data.name,
        products: data.products,
      }));
    },
  });
};

export function CrossCategorySearch({
  searchTerm,
  currentCategory,
}: {
  searchTerm: string;
  currentCategory: string;
}) {
  const results = useCrossCategorySearch(searchTerm, currentCategory);

  if (results.isLoading || !results.data || results.data.length === 0) return null;

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.iconWrap}>
          <Ionicons name="search" size={18} color={colors.primary} />
        </View>
        <View style={styles.body}>
          <Text style={styles.title}>Found in other categories</Text>
          <Text style={styles.sub}>
            We found &quot;{searchTerm}&quot; in other marketplace categories:
          </Text>
          {results.data.map((result) => (
            <View key={result.category} style={styles.result}>
              <Pressable
                style={styles.resultBtn}
                onPress={() =>
                  router.push({
                    pathname: `/category/${result.slug}`,
                    params: { search: searchTerm },
                  } as any)
                }
              >
                <Ionicons name="cube-outline" size={14} color={colors.primary} />
                <Text style={styles.resultLabel}>{result.label}</Text>
                <View style={styles.countPill}>
                  <Text style={styles.countText}>{result.count}</Text>
                </View>
                <Ionicons name="arrow-forward" size={14} color={colors.primary} />
              </Pressable>
              {result.products.length > 0 && (
                <View style={styles.productChips}>
                  {result.products.map((name, idx) => (
                    <View key={idx} style={styles.productChip}>
                      <Text style={styles.productChipText}>{name}</Text>
                    </View>
                  ))}
                  {result.count > result.products.length && (
                    <Text style={styles.moreText}>
                      +{result.count - result.products.length} more
                    </Text>
                  )}
                </View>
              )}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(228,45,64,0.2)',
    backgroundColor: 'rgba(228,45,64,0.05)',
  },
  row: { flexDirection: 'row', gap: spacing.sm },
  iconWrap: {
    backgroundColor: 'rgba(228,45,64,0.1)',
    padding: spacing.sm,
    borderRadius: radius.md,
    alignSelf: 'flex-start',
  },
  body: { flex: 1 },
  title: { ...typography.body, fontWeight: '700', color: colors.text },
  sub: { ...typography.caption, color: colors.textMuted, marginVertical: spacing.sm },
  result: { gap: 6, marginBottom: spacing.sm },
  resultBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    backgroundColor: colors.surface,
  },
  resultLabel: { ...typography.caption, fontWeight: '600', color: colors.text },
  countPill: {
    backgroundColor: 'rgba(228,45,64,0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
  },
  countText: { fontSize: 11, color: colors.primary },
  productChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginLeft: spacing.lg,
  },
  productChip: {
    backgroundColor: colors.background,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  productChipText: { fontSize: 11, color: colors.textMuted },
  moreText: { fontSize: 11, color: colors.textMuted, alignSelf: 'center' },
});
