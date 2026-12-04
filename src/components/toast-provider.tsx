import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';

import { useDesignSystem } from '@/components/design-system-provider';

type ToastKind = 'success' | 'error' | 'income' | 'expense';
type ToastState = { id: number; message: string; kind: ToastKind } | null;
type ToastContextValue = {
  showToast: (message: string, kind?: ToastKind) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: PropsWithChildren) {
  const { tokens } = useDesignSystem();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastState>(null);
  const nextId = useRef(0);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = null;
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, kind: ToastKind = 'success') => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    setToast({ id: ++nextId.current, message, kind });
    dismissTimer.current = setTimeout(() => setToast(null), 2100);
  }, []);

  useEffect(() => () => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
  }, []);

  const isExpense = toast?.kind === 'error' || toast?.kind === 'expense';
  const color = isExpense ? tokens.statusExpense : tokens.statusIncome;

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <Modal
        visible={toast !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={dismiss}>
        <View pointerEvents="box-none" style={styles.modalHost}>
          {toast ? (
            <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 10 }]}>
              <View style={[styles.toast, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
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
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within a ToastProvider.');
  return context;
}

const styles = StyleSheet.create({
  modalHost: {
    flex: 1,
  },
  host: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 10000,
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
