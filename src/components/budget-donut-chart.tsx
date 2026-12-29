import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { useDesignSystem } from '@/components/design-system-provider';

export type DonutSegment = {
  id: string;
  label: string;
  valueCents: number;
  limitCents: number;
  color: string;
  pct: number;
};

export type DonutMode = 'spent' | 'allocated';

function formatShortMoney(cents: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function BudgetDonutChart({
  segments,
  totalAllocatedCents,
  totalSpentCents,
  mode,
  selectedId,
  onSelect,
  kind,
  size = 186,
  strokeWidth = 22,
}: {
  segments: DonutSegment[];
  totalAllocatedCents: number;
  totalSpentCents: number;
  mode: DonutMode;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  kind: 'expense' | 'income';
  size?: number;
  strokeWidth?: number;
}) {
  const { tokens, hideBalances } = useDesignSystem();
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  const totalBase = useMemo(() => {
    if (mode === 'allocated') return totalAllocatedCents;
    return Math.max(totalAllocatedCents, totalSpentCents, 1);
  }, [mode, totalAllocatedCents, totalSpentCents]);

  const arcs = useMemo(() => {
    const active = segments.filter((seg) => seg.valueCents > 0);
    if (!active.length || totalBase <= 0) return [];
    let offset = 0;
    return active.map((seg) => {
      const rawFraction = seg.valueCents / totalBase;
      const fraction = Math.max(rawFraction, 0);
      const dashLength = Math.min(fraction, 1) * circumference;
      const startOffset = offset;
      offset += dashLength;
      return {
        ...seg,
        dashLength,
        startOffset,
      };
    });
  }, [segments, totalBase, circumference]);

  const selected = useMemo(
    () => (selectedId ? segments.find((s) => s.id === selectedId) ?? null : null),
    [segments, selectedId]
  );

  const remainingCents = totalAllocatedCents - totalSpentCents;
  const isOver = kind === 'expense' && remainingCents < 0;
  const usedPct = totalAllocatedCents > 0 ? Math.round((totalSpentCents / totalAllocatedCents) * 100) : 0;

  const centerTitle = selected
    ? selected.label
    : kind === 'income'
      ? 'Remaining'
      : isOver
        ? 'Over by'
        : 'Remaining';

  const centerValue = hideBalances
    ? '••••••'
    : selected
      ? formatShortMoney(selected.valueCents)
      : formatShortMoney(Math.abs(remainingCents));

  const centerSub = selected
    ? `${hideBalances ? '••' : formatShortMoney(selected.limitCents)} limit · ${selected.pct}%`
    : totalAllocatedCents > 0
      ? `${usedPct}% ${kind === 'income' ? 'received' : 'used'}`
      : 'No limits yet';

  const hasData = totalAllocatedCents > 0 || totalSpentCents > 0;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <G rotation="-90" origin={`${center}, ${center}`}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={tokens.bgElevated}
            strokeWidth={strokeWidth}
          />
          {hasData &&
            arcs.map((arc) => {
              const isSelected = selectedId === arc.id;
              const isDimmed = selectedId !== null && !isSelected;
              return (
                <Circle
                  key={arc.id}
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth={isSelected ? strokeWidth + 5 : strokeWidth}
                  strokeDasharray={`${Math.max(arc.dashLength - 2, 0)} ${circumference}`}
                  strokeDashoffset={-arc.startOffset}
                  strokeLinecap="butt"
                  opacity={isDimmed ? 0.35 : 1}
                  onPress={() => onSelect(isSelected ? null : arc.id)}
                />
              );
            })}
        </G>
      </Svg>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reset selected category"
        onPress={() => onSelect(null)}
        style={styles.centerOverlay}>
        <Text
          numberOfLines={1}
          style={[styles.centerLabel, { color: tokens.textMuted }]}>
          {centerTitle}
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.centerAmount,
            { color: isOver && !selected ? tokens.statusExpense : tokens.textPrimary },
          ]}>
          {centerValue}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.centerSub, { color: tokens.textMuted }]}>
          {centerSub}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  centerOverlay: {
    position: 'absolute',
    width: '62%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  centerLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  centerAmount: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  centerSub: {
    fontSize: 10,
    fontWeight: '600',
  },
});
