import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/app-button';
import { useDesignSystem } from '@/components/design-system-provider';
import type { DesignTokenSet } from '@/constants/design-system';

export type BottomNavItem = {
  key: string;
  label: string;
  icon: ComponentProps<typeof SymbolView>['name'];
};

type BottomNavProps = {
  items: readonly BottomNavItem[];
  selectedKey: string;
  onSelect: (key: string) => void;
  onAdd: () => void;
  theme?: DesignTokenSet;
};

export function BottomNav({
  items,
  selectedKey,
  onSelect,
  onAdd,
  theme: themeOverride,
}: BottomNavProps) {
  const { tokens } = useDesignSystem();
  const theme = themeOverride ?? tokens;
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.safeArea,
        {
          paddingBottom: Math.max(insets.bottom, 8),
          backgroundColor: theme.bgApp,
          borderTopColor: theme.border,
        },
      ]}>
      <View style={styles.row}>
        {items.map((item) => {
          const selected = item.key === selectedKey;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={item.label}
              onPress={() => onSelect(item.key)}
              style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}>
              <SymbolView
                name={item.icon}
                tintColor={selected ? theme.accentPrimary : theme.textMuted}
                size={20}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.itemLabel,
                  { color: selected ? theme.textPrimary : theme.textMuted },
                ]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
        <AppButton
          accessibilityLabel="Add transaction"
          onPress={onAdd}
          style={[styles.addButton, { backgroundColor: theme.accentPrimary }]}
          contentStyle={styles.addButtonContent}
          theme={theme}>
          <Text style={[styles.addLabel, { color: theme.bgApp }]}>+</Text>
        </AppButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingHorizontal: 12,
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  item: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  itemPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
  itemLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  addButton: {
    width: 52,
    height: 52,
    minHeight: 52,
    paddingHorizontal: 0,
    borderWidth: 0,
    borderRadius: 26,
    marginLeft: 4,
    elevation: 5,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  addButtonContent: {
    width: '100%',
    height: '100%',
  },
  addLabel: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '400',
    marginTop: -2,
  },
});
