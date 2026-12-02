import { useEffect, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import type { DesignTokenSet } from '@/constants/design-system';
import { useDesignSystem } from '@/components/design-system-provider';

export type SegmentOption<Value extends string = string> = {
  label: string;
  value: Value;
};

type SegmentedControlProps<Value extends string> = {
  options: readonly SegmentOption<Value>[];
  value: Value;
  onValueChange: (value: Value) => void;
  theme?: DesignTokenSet;
};

export function SegmentedControl<Value extends string>({
  options,
  value,
  onValueChange,
  theme: themeOverride,
}: SegmentedControlProps<Value>) {
  const { tokens } = useDesignSystem();
  const theme = themeOverride ?? tokens;
  const [width, setWidth] = useState(0);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const [progress] = useState(() => new Animated.Value(selectedIndex));
  const innerWidth = Math.max(width - 8, 0);
  const segmentWidth = options.length > 0 ? innerWidth / options.length : 0;

  useEffect(() => {
    Animated.spring(progress, {
      toValue: selectedIndex,
      useNativeDriver: true,
      speed: 24,
      bounciness: 2,
    }).start();
  }, [progress, selectedIndex]);

  const handleLayout = (event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
  };

  const translateX = progress.interpolate({
    inputRange: [0, Math.max(options.length - 1, 1)],
    outputRange: [0, Math.max(innerWidth - segmentWidth, 0)],
  });

  return (
    <View
      onLayout={handleLayout}
      style={[styles.container, { backgroundColor: theme.bgCard, borderColor: theme.border }]}>
      {width > 0 && options.length > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.activePill,
            {
              backgroundColor: theme.bgElevated,
              width: segmentWidth,
              transform: [{ translateX }],
            },
          ]}
        />
      )}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onValueChange(option.value)}
            style={styles.segment}>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                { color: selected ? theme.textPrimary : theme.textMuted },
              ]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'stretch',
    padding: 4,
    borderWidth: 1,
    borderRadius: 999,
    overflow: 'hidden',
  },
  activePill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 999,
  },
  segment: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
});
