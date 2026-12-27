import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';

import { useDesignSystem } from '@/components/design-system-provider';

type ToastKind = 'success' | 'error' | 'income' | 'expense';
type ToastState = { id: number; message: string; kind: ToastKind } | null;
type ToastContextValue = {
  showToast: (message: string, kind?: ToastKind) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);
const TOAST_DURATION_MS = 2500;

export function ToastProvider({ children }: PropsWithChildren) {
  const { tokens } = useDesignSystem();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastState>(null);
  const nextId = useRef(0);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const translateY = useSharedValue(-120);
  const opacity = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const dismiss = useCallback(() => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    dismissTimer.current = null;
    translateY.value = withTiming(-120, { duration: 220 });
    opacity.value = withTiming(0, { duration: 200 });
    hideTimer.current = setTimeout(() => {
      setToast(null);
      hideTimer.current = null;
    }, 230);
  }, [opacity, translateY]);

  const showToast = useCallback(
    (message: string, kind: ToastKind = 'success') => {
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = null;
      setToast({ id: ++nextId.current, message, kind });
      translateY.value = withSpring(0, { damping: 18, stiffness: 180 });
      opacity.value = withTiming(1, { duration: 180 });
      dismissTimer.current = setTimeout(() => {
        dismiss();
      }, TOAST_DURATION_MS);
    },
    [dismiss, opacity, translateY]
  );

  useEffect(() => () => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);

  const isExpense = toast?.kind === 'error' || toast?.kind === 'expense';
  const color = isExpense ? tokens.statusExpense : tokens.statusIncome;

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast ? (
        <View
          pointerEvents="box-none"
          style={[styles.host, { top: insets.top + 10 }]}>
          <Animated.View
            style={[
              styles.toast,
              { backgroundColor: tokens.bgCard, borderColor: tokens.border },
              animatedStyle,
            ]}>
            <Pressable
              accessibilityRole="alert"
              accessibilityLabel={toast.message}
              onPress={dismiss}
              style={styles.toastBody}>
              <View style={[styles.icon, { backgroundColor: tokens.bgElevated }]}>
                <SymbolView
                  name={
                    isExpense
                      ? { ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }
                      : { ios: 'checkmark', android: 'check', web: 'check' }
                  }
                  tintColor={color}
                  size={17}
                />
              </View>
              <Text numberOfLines={2} style={[styles.message, { color: tokens.textPrimary }]}>
                {toast.message}
              </Text>
              <View style={[styles.status, { backgroundColor: color }]} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss notification"
              onPress={dismiss}
              hitSlop={8}
              style={styles.closeButton}>
              <SymbolView
                name={{ ios: 'xmark', android: 'close', web: 'close' }}
                tintColor={tokens.textMuted}
                size={15}
              />
            </Pressable>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within a ToastProvider.');
  return context;
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 10000,
    elevation: 20,
    alignItems: 'center',
  },
  toast: {
    width: '100%',
    maxWidth: 480,
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 8,
    paddingVertical: 7,
    elevation: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
  },
  toastBody: {
    flex: 1,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingLeft: 5,
  },
  icon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  message: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
  },
  closeButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  status: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
});
