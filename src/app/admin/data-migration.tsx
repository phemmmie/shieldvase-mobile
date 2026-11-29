import React, { useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/api/supabase';
import { constructionProducts } from '@/features/admin/data/constructionProducts';
import { useToast } from '@/components/Toast';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/DataMigration.tsx — one-time seeder moving the
// static construction products into categories/brands/cities/unified_products/
// vendor_products. Same idempotent "skip if exists" behaviour.

export default function DataMigrationScreen() {
  const toast = useToast();
  const [migrating, setMigrating] = useState(false);
  const [status, setStatus] = useState<string[]>([]);

  const addStatus = (message: string) => {
    setStatus((prev) => [...prev, message]);
  };

  const migrateConstructionData = async () => {
    setMigrating(true);
    setStatus([]);

    try {
      addStatus('Starting migration of categories…');
      const categories = [
        { name: 'Core Building Materials', slug: 'core-building-materials' },
        { name: 'Metals & Structural Components', slug: 'metals-structural-components' },
        { name: 'Wood & Finishing Materials', slug: 'wood-finishing-materials' },
        { name: 'Flooring & Surface Materials', slug: 'flooring-surface-materials' },
      ];

      const categoryMap: Record<string, string> = {};
      const subcategoryMap: Record<string, string> = {};

      for (const cat of categories) {
        const { data: existingCat } = await supabase
          .from('categories').select('id').eq('slug', cat.slug).maybeSingle();
        if (!existingCat) {
          const { data: newCat, error } = await supabase
            .from('categories').insert([{ ...cat, is_active: true }]).select('id').single();
          if (error) throw error;
          categoryMap[cat.name] = newCat.id;
        } else {
          categoryMap[cat.name] = existingCat.id;
        }
      }

      const subcategoriesMapping: Record<string, { name: string; slug: string; parent: string }[]> = {
        cement: [{ name: 'Cement', slug: 'cement', parent: 'Core Building Materials' }],
        concrete: [{ name: 'Concrete Mix', slug: 'concrete-mix', parent: 'Core Building Materials' }],
        bricks: [{ name: 'Bricks', slug: 'bricks', parent: 'Core Building Materials' }],
        timber: [{ name: 'Timber', slug: 'timber', parent: 'Wood & Finishing Materials' }],
        'steel-structures': [{ name: 'Steel', slug: 'steel', parent: 'Metals & Structural Components' }],
        roofing: [{ name: 'Roofing', slug: 'roofing', parent: 'Flooring & Surface Materials' }],
      };

      for (const [key, subcats] of Object.entries(subcategoriesMapping)) {
        for (const subcat of subcats) {
          const parentId = categoryMap[subcat.parent];
          const { data: existingSub } = await supabase
            .from('categories').select('id').eq('slug', subcat.slug).maybeSingle();
          if (!existingSub) {
            const { data: newSub, error } = await supabase
              .from('categories')
              .insert([{ name: subcat.name, slug: subcat.slug, parent_id: parentId, is_active: true }])
              .select('id').single();
            if (error) throw error;
            subcategoryMap[key] = newSub.id;
          } else {
            subcategoryMap[key] = existingSub.id;
          }
        }
      }
      addStatus('✓ Categories migrated successfully');

      addStatus('Migrating brands…');
      const brandSet = new Set<string>();
      constructionProducts.forEach((product) => {
        product.availableIn.forEach((a) => brandSet.add(a.brand));
      });
      const brandMap: Record<string, string> = {};
      for (const brandName of brandSet) {
        const slug = brandName.toLowerCase().replace(/\s+/g, '-');
        const { data: existingBrand } = await supabase
          .from('brands').select('id').eq('slug', slug).maybeSingle();
        if (!existingBrand) {
          const { data: newBrand, error } = await supabase
            .from('brands').insert([{ name: brandName, slug, is_active: true }]).select('id').single();
          if (error) throw error;
          brandMap[brandName] = newBrand.id;
          addStatus(`  ✓ Brand: ${brandName}`);
        } else {
          brandMap[brandName] = existingBrand.id;
        }
      }
      addStatus('✓ Brands migrated successfully');

      addStatus('Migrating cities…');
      const citySet = new Set<string>();
      constructionProducts.forEach((product) => {
        product.availableIn.forEach((a) => citySet.add(a.city));
      });
      const cityStateMap: Record<string, string> = {
        Lagos: 'Lagos State',
        Abuja: 'FCT',
        Ibadan: 'Oyo State',
        Kano: 'Kano State',
        Kaduna: 'Kaduna State',
        'Ogun State': 'Ogun State',
        Porthacort: 'Rivers State', // typo kept for parity with source data
      };
      const cityMap: Record<string, string> = {};
      for (const cityName of citySet) {
        const slug = cityName.toLowerCase().replace(/\s+/g, '-');
        const { data: existingCity } = await supabase
          .from('cities').select('id').eq('slug', slug).maybeSingle();
        if (!existingCity) {
          const { data: newCity, error } = await supabase
            .from('cities')
            .insert([{
              name: cityName,
              state: cityStateMap[cityName] || 'Unknown State',
              country: 'Nigeria',
              slug,
              is_active: true,
            }])
            .select('id').single();
          if (error) throw error;
          cityMap[cityName] = newCity.id;
          addStatus(`  ✓ City: ${cityName}`);
        } else {
          cityMap[cityName] = existingCity.id;
        }
      }
      addStatus('✓ Cities migrated successfully');

      const { data: adminUser } = await supabase
        .from('user_roles').select('user_id').eq('role', 'admin').limit(1).maybeSingle();
      const adminId = adminUser?.user_id || null;

      addStatus('Creating unified products…');
      let productCount = 0;
      const productImages: Record<string, string[]> = {
        cement: [
          '/lovable-uploads/bd92753b-b22b-4bb1-bdb4-5b5c89a15121.png',
          '/lovable-uploads/0672c17c-504b-44ce-84d1-2194336aad04.png',
        ],
        concrete: [
          '/lovable-uploads/48e49ab0-4531-460b-9950-9751680b5277.png',
          '/lovable-uploads/11b372cc-69ab-43f7-b1d8-29e7e77b122e.png',
        ],
        bricks: [
          '/lovable-uploads/403980db-84bb-4c9f-be73-d5d71f0164dc.png',
          '/lovable-uploads/bd92753b-b22b-4bb1-bdb4-5b5c89a15121.png',
        ],
        timber: [
          '/lovable-uploads/0672c17c-504b-44ce-84d1-2194336aad04.png',
          '/lovable-uploads/48e49ab0-4531-460b-9950-9751680b5277.png',
        ],
        'steel-structures': [
          '/lovable-uploads/11b372cc-69ab-43f7-b1d8-29e7e77b122e.png',
          '/lovable-uploads/403980db-84bb-4c9f-be73-d5d71f0164dc.png',
        ],
        roofing: [
          '/lovable-uploads/bd92753b-b22b-4bb1-bdb4-5b5c89a15121.png',
          '/lovable-uploads/0672c17c-504b-44ce-84d1-2194336aad04.png',
        ],
      };

      for (const product of constructionProducts) {
        const { data: existingProduct } = await supabase
          .from('unified_products').select('id').eq('name', product.title).maybeSingle();
        if (!existingProduct) {
          const defaultBrand = product.availableIn[0]?.brand;
          const brandId = defaultBrand ? brandMap[defaultBrand] : null;
          const images = productImages[product.category] || ['/lovable-uploads/bd92753b-b22b-4bb1-bdb4-5b5c89a15121.png'];

          const { data: newProduct, error } = await supabase
            .from('unified_products')
            .insert([{
              name: product.title,
              category_id:
                categoryMap['Core Building Materials'] ||
                categoryMap['Metals & Structural Components'] ||
                categoryMap['Wood & Finishing Materials'],
              subcategory_id: subcategoryMap[product.category],
              brand_id: brandId,
              product_type: product.category,
              description: `High-quality ${product.title} for construction projects`,
              base_price: Math.floor(Math.random() * 50000) + 1000,
              price_unit: product.category === 'concrete' ? 'm³' : product.category === 'timber' ? 'm²' : 'unit',
              status: 'active',
              specifications: {},
              images,
              created_by: adminId,
            }])
            .select('id').single();
          if (error) {
            console.error(`Failed to create product ${product.title}:`, error);
            continue;
          }

          const cityAssociations = product.availableIn
            .map((a) => {
              const cityId = cityMap[a.city];
              return cityId ? { product_id: newProduct.id, city_id: cityId } : null;
            })
            .filter(Boolean) as { product_id: string; city_id: string }[];
          if (cityAssociations.length > 0) {
            await supabase.from('unified_product_cities').insert(cityAssociations);
          }
          productCount++;
          if (productCount % 10 === 0) addStatus(`  ✓ Created ${productCount} products…`);
        }
      }
      addStatus(`✓ Created ${productCount} unified products successfully`);

      addStatus('Creating vendor product associations…');
      const { data: vendors } = await supabase
        .from('vendor_profiles').select('user_id').limit(5);
      if (vendors && vendors.length > 0) {
        const { data: products } = await supabase
          .from('unified_products')
          .select('id, base_price, brand_id, images')
          .limit(30);
        if (products) {
          const vendorImages = [
            '/lovable-uploads/bd92753b-b22b-4bb1-bdb4-5b5c89a15121.png',
            '/lovable-uploads/0672c17c-504b-44ce-84d1-2194336aad04.png',
            '/lovable-uploads/48e49ab0-4531-460b-9950-9751680b5277.png',
            '/lovable-uploads/11b372cc-69ab-43f7-b1d8-29e7e77b122e.png',
            '/lovable-uploads/403980db-84bb-4c9f-be73-d5d71f0164dc.png',
          ];
          for (const product of products) {
            const numVendors = Math.floor(Math.random() * 3) + 1;
            for (const vendor of vendors.slice(0, numVendors)) {
              const markup = 1 + Math.random() * 0.3;
              const { error } = await supabase.from('vendor_products').insert([{
                vendor_id: vendor.user_id,
                unified_product_id: product.id,
                price: Math.floor((product.base_price || 1000) * markup),
                stock_quantity: Math.floor(Math.random() * 1000) + 10,
                min_order_quantity: 1,
                lead_time_days: Math.floor(Math.random() * 14) + 1,
                brand_id: product.brand_id,
                vendor_images: vendorImages,
                status: 'active',
              }]);
              if (error) console.error('Failed to create vendor product:', error);
            }
          }
          addStatus('✓ Created vendor product associations');
        }
      }

      addStatus('🎉 Migration completed successfully!');
      toast.show('success', 'Construction data migration completed');
    } catch (error: any) {
      console.error('Migration error:', error);
      addStatus(`❌ Error: ${error?.message}`);
      toast.show('error', 'Migration failed — check the status log');
    } finally {
      setMigrating(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Data Migration' }} />
      <Text style={styles.title}>Data Migration</Text>
      <Text style={styles.subtitle}>One-time migration of construction products to database</Text>

      <View style={styles.alert}>
        <Ionicons name="alert-circle-outline" size={16} color="#B45309" />
        <Text style={styles.alertText}>
          Migrates categories, subcategories, brands, cities, and sample products. Run this only once
          to seed initial data.
        </Text>
      </View>

      <Pressable
        style={[styles.startBtn, migrating && { opacity: 0.6 }]}
        disabled={migrating}
        onPress={migrateConstructionData}
      >
        {migrating ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Ionicons name="cloud-upload-outline" size={16} color="#fff" />
            <Text style={styles.startBtnText}>Start migration</Text>
          </>
        )}
      </Pressable>

      {status.length > 0 ? (
        <View style={styles.statusBox}>
          <Text style={styles.statusTitle}>Migration status</Text>
          {status.map((s, i) => (
            <View key={i} style={styles.statusRow}>
              {s.startsWith('✓') ? (
                <Ionicons name="checkmark-circle" size={14} color="#16A34A" />
              ) : s.startsWith('❌') ? (
                <Ionicons name="alert-circle" size={14} color="#DC2626" />
              ) : s.startsWith('🎉') ? (
                <Ionicons name="checkmark-circle" size={14} color="#16A34A" />
              ) : (
                <View style={{ width: 14 }} />
              )}
              <Text style={styles.statusText}>{s.replace(/^[✓❌🎉]\s*/u, '')}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  alert: {
    flexDirection: 'row', gap: spacing.sm, backgroundColor: '#FEF3C7',
    borderRadius: 8, padding: spacing.md, marginBottom: spacing.md,
  },
  alertText: { flex: 1, ...typography.caption, color: '#92400E' },
  startBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: colors.primary, borderRadius: 8, paddingVertical: spacing.sm + 2,
  },
  startBtnText: { color: '#fff', fontWeight: '600' },
  statusBox: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginTop: spacing.md,
  },
  statusTitle: { ...typography.caption, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  statusRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginTop: 4 },
  statusText: { flex: 1, ...typography.caption, color: colors.text },
});
