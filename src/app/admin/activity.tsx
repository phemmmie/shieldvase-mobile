import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { Stack } from 'expo-router';
import { ActivityLogView } from '@/features/admin/ActivityLogView';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/ActivityLog.tsx
export default function ActivityLogScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Activity Log' }} />
      <Text style={styles.title}>Activity Log</Text>
      <Text style={styles.subtitle}>Every recorded event across bot, web, admin and system channels</Text>
      <ActivityLogView />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
});
