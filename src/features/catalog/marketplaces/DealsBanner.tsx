import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '@/theme';

/**
 * Mobile port of web components/deals/DealsNotificationBanner.tsx.
 * Web renders a dismissible banner under the header on every marketplace
 * page; its two cards open ViewGroupBuysModal / ViewPriceLocksModal.
 * Mobile equivalent: the same two cards deep-link into the deals hub
 * segments instead of modals.
 */
export function DealsBanner() {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setVisible(false)}
        style={styles.close}
        hitSlop={8}
        accessibilityLabel="Dismiss deals banner"
      >
        <Ionicons name="close" size={14} color={colors.textMuted} />
      </Pressable>

      <View style={styles.row}>
        <Pressable
          style={styles.card}
          onPress={() => router.push({ pathname: '/deals', params: { segment: 'group' } } as any)}
        >
          <View style={styles.cardHead}>
            <View style={[styles.iconWrap, { backgroundColor: 'rgba(228,45,64,0.08)' }]}>
              <Ionicons name="people" size={14} color={colors.primary} />
            </View>
            <View style={[styles.tag, { backgroundColor: 'rgba(228,45,64,0.12)' }]}>
              <Text style={[styles.tagText, { color: colors.primary }]}>Save More</Text>
            </View>
          </View>
          <Text style={styles.cardTitle}>Group Buys</Text>
          <Text style={styles.cardSub}>Share costs & save on shipping</Text>
          <View style={styles.linkRow}>
            <Text style={[styles.linkText, { color: colors.primary }]}>View Deals</Text>
            <Ionicons name="chevron-forward" size={12} color={colors.primary} />
          </View>
        </Pressable>

        <Pressable
          style={styles.card}
          onPress={() => router.push({ pathname: '/deals', params: { segment: 'lock' } } as any)}
        >
          <View style={styles.cardHead}>
            <View style={[styles.iconWrap, { backgroundColor: 'rgba(0,119,73,0.08)' }]}>
              <Ionicons name="lock-closed" size={14} color={colors.secondary} />
            </View>
            <View style={[styles.tag, { backgroundColor: 'rgba(0,119,73,0.12)' }]}>
              <Text style={[styles.tagText, { color: colors.secondary }]}>Lock In</Text>
            </View>
          </View>
          <Text style={styles.cardTitle}>Price Locks</Text>
          <Text style={styles.cardSub}>Fix today&apos;s price, pay later</Text>
          <View style={styles.linkRow}>
            <Text style={[styles.linkText, { color: colors.secondary }]}>View Deals</Text>
            <Ionicons name="chevron-forward" size={12} color={colors.secondary} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(228,45,64,0.15)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  close: { position: 'absolute', top: 4, right: 4, zIndex: 1, padding: 4 },
  row: { flexDirection: 'row', gap: spacing.sm },
  card: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.8)',
    borderWidth: 1,
    borderColor: 'rgba(228,45,64,0.15)',
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  iconWrap: { padding: 6, borderRadius: radius.sm },
  tag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.pill },
  tagText: { fontSize: 10, fontWeight: '600' },
  cardTitle: { ...typography.caption, fontWeight: '700', color: colors.text },
  cardSub: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 2,
    marginBottom: 6,
  },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  linkText: { fontSize: 10, fontWeight: '600' },
});
