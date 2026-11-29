import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '@/theme';

/** Labelled proportional bar — stands in for the recharts bar rows the web
 * admin pages use (category revenue share, feature engagement, etc). */
export function BarRow({
  label,
  value,
  max,
  right,
  color = colors.primary,
}: {
  label: string;
  value: number;
  max: number;
  right?: string;
  color?: string;
}) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <View style={styles.row}>
      <View style={styles.rowHeader}>
        <Text style={styles.rowLabel} numberOfLines={1}>{label}</Text>
        {right ? <Text style={styles.rowRight}>{right}</Text> : null}
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.max(pct, 2)}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** Simple column chart for daily counts — replaces the recharts BarChart on
 * bot-ops overview. Labels show first/last/first-of-each to stay readable. */
export function MiniBars({
  data,
  height = 120,
  formatLabel,
}: {
  data: { label: string; value: number }[];
  height?: number;
  formatLabel?: (label: string, index: number) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const tickEvery = Math.ceil(data.length / 7);
  return (
    <View>
      <View style={[styles.chart, { height }]}>
        {data.map((d, i) => (
          <View key={i} style={styles.barCol}>
            <View
              style={[
                styles.bar,
                { height: Math.max(2, (d.value / max) * (height - 8)) },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.axis}>
        {data.map((d, i) => (
          <Text key={i} style={styles.axisLabel} numberOfLines={1}>
            {i % tickEvery === 0 ? (formatLabel ? formatLabel(d.label, i) : d.label) : ''}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { marginBottom: spacing.sm },
  rowHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  rowLabel: { ...typography.caption, color: colors.text, flex: 1, marginRight: spacing.sm },
  rowRight: { ...typography.micro, color: colors.textMuted },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  barCol: { flex: 1, justifyContent: 'flex-end' },
  bar: { backgroundColor: colors.primary, borderRadius: 2 },
  axis: { flexDirection: 'row', gap: 2, marginTop: 4 },
  axisLabel: { flex: 1, fontSize: 8, color: colors.textFaint },
});
