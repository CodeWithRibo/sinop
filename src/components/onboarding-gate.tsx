import { useEffect, useState, type PropsWithChildren } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

import { useDesignSystem } from '@/components/design-system-provider';
import { useToast } from '@/components/toast-provider';
import { updateUserMeta, useUserMeta } from '@/db';

export function OnboardingGate({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const { tokens } = useDesignSystem();
  const { showToast } = useToast();
  const userMeta = useUserMeta();
  const [nickname, setNickname] = useState('');
  const [saving, setSaving] = useState(false);
  const [minimumLoadingComplete, setMinimumLoadingComplete] = useState(false);
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.04, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    );
    const profileComplete = !!userMeta.data?.nickname;
    if (!profileComplete) animation.start();
    const timer = setTimeout(() => setMinimumLoadingComplete(true), 1100);
    return () => {
      animation.stop();
      clearTimeout(timer);
    };
  }, [pulse, userMeta.data?.nickname]);

  const finishOnboarding = async () => {
    const cleanedNickname = nickname.trim();
    if (!cleanedNickname || saving) return;
    setSaving(true);
    try {
      await updateUserMeta(db, { nickname: cleanedNickname });
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save your nickname.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (userMeta.loading || (!userMeta.data?.nickname && !minimumLoadingComplete)) {
    return (
      <View style={[styles.screen, { backgroundColor: tokens.bgApp }]}>
        <Animated.Image
          accessibilityLabel="Sinop"
          source={require('../../assets/images/sinop.jpg')}
          resizeMode="contain"
          style={[styles.loadingLogo, { transform: [{ scale: pulse }] }]}
        />
        <ActivityIndicator color={tokens.accentPrimary} size="small" />
        <Text style={[styles.loadingLabel, { color: tokens.textMuted }]}>Getting your money in focus…</Text>
      </View>
    );
  }

  if (userMeta.error || !userMeta.data) {
    return (
      <View style={[styles.screen, { backgroundColor: tokens.bgApp }]}>
        <Image source={require('../../assets/images/sinop.jpg')} resizeMode="contain" style={styles.formLogo} />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Sinop could not load</Text>
        <Text style={[styles.description, { color: tokens.textMuted }]}>
          {userMeta.error?.message ?? 'Your local profile is unavailable.'}
        </Text>
      </View>
    );
  }

  if (userMeta.data.nickname) return children;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: tokens.bgApp }]}>
      <View style={styles.form}>
        <Animated.Image
          accessibilityLabel="Sinop"
          source={require('../../assets/images/sinop.jpg')}
          resizeMode="contain"
          style={[styles.formLogo, { transform: [{ scale: pulse }] }]}
        />
        <Text style={[styles.eyebrow, { color: tokens.accentPrimary }]}>A FRESH START, YOUR WAY</Text>
        <Text style={[styles.title, { color: tokens.textPrimary }]}>What should we call you?</Text>
        <Text style={[styles.description, { color: tokens.textMuted }]}>
          Your name will appear in your personal dashboard. It stays on this device.
        </Text>
        <TextInput
          accessibilityLabel="Your nickname"
          autoCapitalize="words"
          autoComplete="nickname"
          maxLength={32}
          onChangeText={setNickname}
          onSubmitEditing={() => void finishOnboarding()}
          placeholder="Enter your nickname"
          placeholderTextColor={tokens.textMuted}
          returnKeyType="done"
          style={[styles.input, { backgroundColor: tokens.bgCard, borderColor: tokens.border, color: tokens.textPrimary }]}
          value={nickname}
        />
        <Pressable
          accessibilityRole="button"
          disabled={!nickname.trim() || saving}
          onPress={() => void finishOnboarding()}
          style={[
            styles.continueButton,
            {
              backgroundColor: tokens.accentPrimary,
              opacity: !nickname.trim() || saving ? 0.55 : 1,
            },
          ]}>
          {saving ? (
            <ActivityIndicator color={tokens.bgApp} />
          ) : (
            <Text style={[styles.continueLabel, { color: tokens.bgApp }]}>Continue</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  form: { width: '100%', maxWidth: 420, alignItems: 'center' },
  loadingLogo: { width: 210, height: 210, marginBottom: 22, borderRadius: 999},
  formLogo: { width: 176, height: 176, marginBottom: 18, borderRadius: 999 },
  loadingLabel: { marginTop: 12, fontSize: 13, fontWeight: '600' },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.3, marginBottom: 11 },
  title: { fontSize: 25, lineHeight: 32, fontWeight: '800', textAlign: 'center' },
  description: { marginTop: 9, marginBottom: 25, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  input: { width: '100%', minHeight: 54, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, fontSize: 16 },
  continueButton: { width: '100%', minHeight: 52, marginTop: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  continueLabel: { fontSize: 15, fontWeight: '800' },
});
