import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '@/theme';

/** Prev/next footer used by the server-paginated admin lists (phone lookup,
 * bizdev order ops, field activity, bot conversations, bot users). */
export function PaginationFooter({
  page,
  pageCount,
  totalCount,
  onPage,
}: {
  page: number;
  pageCount: number;
  totalCount: number;
  onPage: (page: number) => void;
}) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.count}>{totalCount} results</Text>
      <View style={styles.controls}>
        <Pressable
          style={[styles.btn, page === 0 && styles.btnDisabled]}
          disabled={page === 0}
          onPress={() => onPage(page - 1)}
        >
          <Text style={styles.btnText}>Prev</Text>
        </Pressable>
        <Text style={styles.page}>
          {page + 1} / {pageCount}
        </Text>
        <Pressable
          style={[styles.btn, page >= pageCount - 1 && styles.btnDisabled]}
          disabled={page >= pageCount - 1}
          onPress={() => onPage(page + 1)}
        >
          <Text style={styles.btnText}>Next</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: spacing.md,
  },
  count: { ...typography.micro, color: colors.textMuted },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  btn: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 6,
    paddingHorizontal: spacing.sm, paddingVertical: 4, backgroundColor: colors.surface,
  },
  btnDisabled: { opacity: 0.4 },
  btnText: { ...typography.micro, color: colors.text, fontWeight: '600' },
  page: { ...typography.micro, color: colors.textMuted },
});
