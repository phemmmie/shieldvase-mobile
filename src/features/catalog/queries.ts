import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import {
  fetchCategories,
  fetchFeaturedProducts,
  fetchProductsByCategory,
  fetchProductBySlug,
  fetchVendorOffers,
  searchProducts,
} from './api';

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: fetchCategories });

export const useFeaturedProducts = () =>
  useQuery({ queryKey: ['products', 'featured'], queryFn: () => fetchFeaturedProducts() });

export const useCategoryProducts = (categoryId: string | undefined) =>
  useQuery({
    queryKey: ['products', 'category', categoryId],
    queryFn: () => fetchProductsByCategory(categoryId!),
    enabled: !!categoryId,
  });

export const useProductSearch = (term: string) =>
  useQuery({
    queryKey: ['products', 'search', term],
    queryFn: () => searchProducts(term),
    enabled: term.trim().length >= 2,
  });

export const useProduct = (slug: string | undefined) =>
  useQuery({
    queryKey: ['product', slug],
    queryFn: () => fetchProductBySlug(slug!),
    enabled: !!slug,
  });

export const useVendorOffers = (unifiedProductId: string | undefined) =>
  useQuery({
    queryKey: ['offers', unifiedProductId],
    queryFn: () => fetchVendorOffers(unifiedProductId!),
    enabled: !!unifiedProductId,
  });

export interface VariantAxisCategoryMap {
  /** category/subcategory id -> labels of its variant-axis fields */
  byCategoryId: Record<string, string[]>;
}

// Port of web hooks/useVariantAxisCategories — one cached lookup of every
// category whose metadata.field_schema declares a variant_axis field.
// Marketplace cards use it to defer spec-sensitive adds to the detail page.
export const useVariantAxisCategories = () =>
  useQuery<VariantAxisCategoryMap>({
    queryKey: ['variant-axis-categories'],
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('categories')
        .select('id, metadata');
      if (error) throw error;
      const byCategoryId: Record<string, string[]> = {};
      for (const row of (data as any[]) || []) {
        const fields: any[] = row?.metadata?.field_schema || [];
        const labels = fields
          .filter((f) => f?.variant_axis === true)
          .map((f) => f.label || f.name)
          .filter(Boolean);
        if (labels.length) byCategoryId[row.id] = labels;
      }
      return { byCategoryId };
    },
  });
