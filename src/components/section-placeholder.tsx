import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyleSheet, Text, View } from 'react-native';

import { useDesignSystem } from '@/components/design-system-provider';

type SectionPlaceholderProps = {
  title: string;
  description: string;
  icon: ComponentProps<typeof SymbolView>['name'];
};

export function SectionPlaceholder({ title, description, icon }: SectionPlaceholderProps) {
  const { tokens } = useDesignSystem();
  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: tokens.bgApp }]}>
      <View style={styles.content}>
        <View style={[styles.iconWrap, { backgroundColor: tokens.bgElevated }]}>
          <SymbolView name={icon} tintColor={tokens.accentPrimary} size={28} />
        </View>
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{title}</Text>
        <Text style={[styles.description, { color: tokens.textMuted }]}>{description}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    paddingBottom: 36,
  },
  iconWrap: {
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    marginBottom: 18,
  },
  title: {
    fontSize: 23,
    fontWeight: '700',
  },
  description: {
    marginTop: 8,
    maxWidth: 280,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
});
