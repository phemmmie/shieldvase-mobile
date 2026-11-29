import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { s3MediaInvoke } from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/MediaLibrary.tsx — three modes over the
// s3-media-manager edge function (list / delete / sign-upload):
// Product images (unified_products.images), static page prefixes, raw browser.
const MARKETPLACES = ['Construction', 'Polymers', 'Chemicals', 'Energy', 'Agriculture'];
const STATIC_PAGES = [
  { label: 'Page Assets', prefix: 'static/assets/' },
  { label: 'Blog & Insights', prefix: 'static/blog/' },
  { label: 'Category Products', prefix: 'static/products/' },
  { label: 'Brand Assets', prefix: 'static/brand/' },
  { label: 'Banners', prefix: 'static/banners/' },
  { label: 'All static/', prefix: 'static/' },
];
const isImage = (k: string) => /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(k);
const formatBytes = (n: number) => {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / Math.pow(1024, i)).toFixed(i ? 1 : 0)} ${u[i]}`;
};

export default function AdminMediaScreen() {
  const [mode, setMode] = useState<'product' | 'static' | 'browse'>('product');
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Media Library' }} />
      <View style={styles.segment}>
        {(['product', 'static', 'browse'] as const).map((m) => (
          <Pressable key={m} style={[styles.segBtn, mode === m && styles.segActive]} onPress={() => setMode(m)}>
            <Text style={[styles.segText, mode === m && styles.segTextActive]}>
              {m === 'product' ? 'Product' : m === 'static' ? 'Static' : 'Browse'}
            </Text>
          </Pressable>
        ))}
      </View>
      {mode === 'product' && <ProductImages />}
      {mode !== 'product' && <S3Browser staticMode={mode === 'static'} />}
    </View>
  );
}

async function pickAndUpload(
  prefix: string,
  onDone: () => void,
  show: (k: 'success' | 'error' | 'info', m: string) => void,
) {
  const res = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.[0]) return;
  const asset = res.assets[0];
  const key = `${prefix}${asset.name || `image-${Date.now()}.jpg`}`;
  try {
    const sign: any = await s3MediaInvoke({
      action: 'sign-upload',
      key,
      contentType: asset.mimeType || 'application/octet-stream',
    });
    const up = await FileSystem.uploadAsync(sign.uploadUrl, asset.uri, {
      httpMethod: 'PUT',
      headers: { 'Content-Type': sign.contentType || asset.mimeType || 'application/octet-stream' },
    });
    if (up.status >= 300) throw new Error(`S3 PUT failed (${up.status})`);
    show('success', `Uploaded ${key}`);
    onDone();
  } catch (e: any) {
    show('error', e?.message || 'Upload failed');
  }
}

function ProductImages() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [marketplace, setMarketplace] = useState(MARKETPLACES[0]);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  const products = useQuery({
    queryKey: ['admin-media-products', marketplace],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('unified_products')
        .select(`
          id, name, images, category_id, subcategory_id,
          category:categories!unified_products_category_id_fkey(name, slug),
          sub:categories!unified_products_subcategory_id_fkey(id, name)
        `)
        .limit(500);
      if (error) throw error;
      const slug = marketplace.toLowerCase();
      return (data || [])
        .filter((p: any) => {
          const n = (p.category?.name || '').toLowerCase();
          const s = (p.category?.slug || '').toLowerCase();
          return n === slug || s === slug;
        })
        .map((p: any) => ({
          id: p.id,
          name: p.name,
          images: Array.isArray(p.images) ? p.images : [],
          subcategory: p.sub?.name || 'Ungrouped',
        }));
    },
  });

  const rows = useMemo(() => products.data ?? [], [products.data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return !q ? rows : rows.filter((p) => p.name.toLowerCase().includes(q));
  }, [rows, search]);

  const deleteImage = (product: any, imageUrl: string) =>
    Alert.alert('Remove image', 'Remove this image from the product?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const newImages = (product.images || []).filter((u: string) => u !== imageUrl);
          const { error } = await supabase
            .from('unified_products')
            .update({ images: newImages })
            .eq('id', product.id);
          if (error) show('error', error.message);
          else {
            try {
              await s3MediaInvoke({ action: 'delete', key: imageUrl.replace(/^https?:\/\/[^/]+\//, '').replace(/^[^/]+\//, '') });
            } catch {
              // S3 cleanup is best-effort (matches web behavior)
            }
            queryClient.invalidateQueries({ queryKey: ['admin-media-products'] });
            show('success', 'Image removed');
          }
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
        {MARKETPLACES.map((m) => (
          <Pressable key={m} style={[styles.chip, marketplace === m && styles.chipActive]} onPress={() => setMarketplace(m)}>
            <Text style={[styles.chipText, marketplace === m && styles.chipTextActive]}>{m}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search products…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>
      {products.isLoading ? (
        <LoadingState label="Loading products…" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No products" hint="No products in this marketplace." />
      ) : (
        filtered.map((p) => (
          <View key={p.id} style={styles.card}>
            <Pressable style={styles.prodHeader} onPress={() => setExpanded(expanded === p.id ? null : p.id)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.prodName} numberOfLines={1}>{p.name}</Text>
                <Text style={styles.meta}>
                  {p.subcategory} · {p.images.length} image{p.images.length === 1 ? '' : 's'}
                </Text>
              </View>
              <Ionicons name={expanded === p.id ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textFaint} />
            </Pressable>
            {expanded === p.id && (
              <View style={styles.imageGrid}>
                {p.images.map((url: string) => (
                  <View key={url} style={styles.imageCell}>
                    <Image source={{ uri: url }} style={styles.image} />
                    <Pressable style={styles.imageDelete} onPress={() => deleteImage(p, url)} hitSlop={6}>
                      <Ionicons name="close" size={12} color={colors.textOnPrimary} />
                    </Pressable>
                  </View>
                ))}
                {p.images.length === 0 && <Text style={styles.meta}>No images.</Text>}
              </View>
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

function S3Browser({ staticMode }: { staticMode: boolean }) {
  const { show } = useToast();
  const [prefix, setPrefix] = useState(STATIC_PAGES[0].prefix);
  const [customPrefix, setCustomPrefix] = useState('');

  const activePrefix = staticMode ? prefix : customPrefix || 'static/';
  const objects = useQuery({
    queryKey: ['admin-media-s3', activePrefix],
    queryFn: async () => {
      const data: any = await s3MediaInvoke({ action: 'list', prefix: activePrefix });
      return (data?.objects || data?.items || data || []) as any[];
    },
  });
  const rows = useMemo(() => (Array.isArray(objects.data) ? objects.data : []), [objects.data]);

  const remove = (key: string) =>
    Alert.alert('Delete object', `Delete ${key}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await s3MediaInvoke({ action: 'delete', key });
            show('success', 'Deleted');
          } catch (e: any) {
            show('error', e?.message || 'Delete failed');
          }
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {staticMode ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
          {STATIC_PAGES.map((p) => (
            <Pressable
              key={p.prefix}
              style={[styles.chip, prefix === p.prefix && styles.chipActive]}
              onPress={() => setPrefix(p.prefix)}
            >
              <Text style={[styles.chipText, prefix === p.prefix && styles.chipTextActive]}>{p.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <View style={styles.searchBox}>
          <Ionicons name="folder-open-outline" size={16} color={colors.textFaint} />
          <TextInput
            style={styles.searchInput}
            placeholder="static/…"
            placeholderTextColor={colors.textFaint}
            value={customPrefix}
            onChangeText={setCustomPrefix}
            autoCapitalize="none"
          />
        </View>
      )}

      <View style={styles.uploadRow}>
        <Button
          title="Upload image here"
          size="sm"
          onPress={() => pickAndUpload(activePrefix, () => objects.refetch(), show)}
        />
        <Text style={styles.meta} numberOfLines={1}>{activePrefix}</Text>
      </View>

      {objects.isLoading ? (
        <LoadingState label="Listing objects…" />
      ) : rows.length === 0 ? (
        <EmptyState title="Empty" hint="No objects under this prefix." />
      ) : (
        rows.map((o: any) => (
          <View key={o.key} style={styles.objRow}>
            {isImage(o.key) && o.url ? (
              <Image source={{ uri: o.url }} style={styles.objThumb} />
            ) : (
              <View style={[styles.objThumb, styles.objThumbEmpty]}>
                <Ionicons name="document-outline" size={14} color={colors.textFaint} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.objKey} numberOfLines={1}>{o.key}</Text>
              <Text style={styles.meta}>{formatBytes(o.size || 0)}</Text>
            </View>
            <Pressable hitSlop={8} onPress={() => remove(o.key)}>
              <Ionicons name="trash-outline" size={16} color={colors.destructive} />
            </Pressable>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    margin: spacing.md,
    marginBottom: 0,
  },
  segBtn: { flex: 1, borderRadius: radius.sm, paddingVertical: spacing.sm, alignItems: 'center' },
  segActive: { backgroundColor: colors.primary },
  segText: { ...typography.bodyStrong, color: colors.textMuted },
  segTextActive: { color: colors.textOnPrimary },
  chips: { marginBottom: spacing.sm },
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
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  searchInput: { flex: 1, ...typography.body, color: colors.text, paddingVertical: spacing.sm },
  uploadRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
    overflow: 'hidden',
  },
  prodHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  prodName: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textFaint },
  imageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, padding: spacing.md, paddingTop: 0 },
  imageCell: { position: 'relative' },
  image: { width: 72, height: 72, borderRadius: 8, backgroundColor: colors.surfaceAlt },
  imageDelete: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.destructive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  objRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    marginBottom: spacing.xs,
  },
  objThumb: { width: 36, height: 36, borderRadius: 6, backgroundColor: colors.surfaceAlt },
  objThumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  objKey: { ...typography.caption, color: colors.text },
});
