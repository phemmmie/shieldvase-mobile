import { StyleSheet, Text, View } from 'react-native';
import SavedProductsScreen from '../saved';
import { colors, spacing, typography } from '@/theme';

// Web parity: /sme/saved (views/sme/Saved.tsx) — "Saved Items" page header
// + the saved-products grid. On web the page body is a "Coming Soon"
// placeholder while the real feature lives in WishlistContent; the mobile
// app already has that fully working port (Individual/Bulk tabs, search,
// add-to-cart, notes) — so the SME page shows the web header over the
// real content instead of the placeholder.
export default function SmeSavedScreen() {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Saved Items</Text>
        <Text style={styles.subtitle}>
          Manage your saved products and track items for future reference
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <SavedProductsScreen hideHeader />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { padding: spacing.lg, paddingBottom: 0 },
  title: { ...typography.h1, fontSize: 22, color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
});
