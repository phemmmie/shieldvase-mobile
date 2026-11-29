import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { Stack } from 'expo-router';
import { ActivityLogView } from '@/features/admin/ActivityLogView';
import { colors, spacing, typography } from '@/theme';

// Web parity: ActivityLog rendered with resourceType="order" — the same view
// the order-activity admin page uses on web.
export default function OrderActivityScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Order Activity' }} />
      <Text style={styles.title}>Order Activity</Text>
      <Text style={styles.subtitle}>Activity log scoped to order events</Text>
      <ActivityLogView resourceType="order" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
});
