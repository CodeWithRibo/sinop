import { useState, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import type { DesignTokenSet } from '@/constants/design-system';
import { useDesignSystem } from '@/components/design-system-provider';

type AppButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost';
  theme?: DesignTokenSet;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

export function AppButton({
  children,
  variant = 'primary',
  theme: themeOverride,
  style,
  contentStyle,
  textStyle,
  disabled,
  onPressIn,
  onPressOut,
  ...pressableProps
}: AppButtonProps) {
  const { tokens } = useDesignSystem();
  const theme = themeOverride ?? tokens;
  const [scale] = useState(() => new Animated.Value(1));
  const foreground =
    variant === 'primary' ? theme.bgApp : theme.textPrimary;
  const background =
    variant === 'primary'
      ? theme.accentPrimary
      : variant === 'secondary'
        ? theme.bgElevated
        : 'transparent';

  const animateScale = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 3,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        {...pressableProps}
        accessibilityRole={pressableProps.accessibilityRole ?? 'button'}
        disabled={disabled}
        onPressIn={(event) => {
          animateScale(0.97);
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          animateScale(1);
          onPressOut?.(event);
        }}
        style={[
          styles.button,
          {
            backgroundColor: background,
            borderColor: variant === 'ghost' ? 'transparent' : theme.border,
            opacity: disabled ? 0.5 : 1,
          },
          style,
        ]}>
        <View style={[styles.content, contentStyle]}>
          {typeof children === 'string' || typeof children === 'number' ? (
            <Text style={[styles.label, { color: foreground }, textStyle]}>{children}</Text>
          ) : (
            children
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
  },
});
