import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type PreviewAccount = {
  bgColor: string;
};

type AccountPreviewCardProps = {
  account: PreviewAccount;
  accountName: string;
  icon: ReactNode;
  balance: string;
};

export function AccountPreviewCard({ account, accountName, icon, balance }: AccountPreviewCardProps) {
  return (
    <View style={[styles.card, { backgroundColor: account.bgColor }]}>
      <View pointerEvents="none" style={styles.watermark} />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']}
        locations={[0, 0.52, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.sheen}
      />

      <View style={styles.topRow}>
        <View style={styles.iconFrame}>{icon}</View>
        <Text numberOfLines={1} style={styles.accountLabel}>{accountName}</Text>
        <Text style={styles.accountKind}>Debit</Text>
      </View>

      <View style={styles.balanceBlock}>
        <Text style={styles.balanceLabel}>BALANCE</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={styles.balanceAmount}>
          {balance}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 174,
    justifyContent: 'space-between',
    borderRadius: 24,
    padding: 18,
    overflow: 'hidden',
  },
  watermark: {
    position: 'absolute',
    width: 150,
    height: 150,
    top: -70,
    left: -58,
    borderRadius: 75,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  sheen: {
    ...StyleSheet.absoluteFill,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  iconFrame: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  accountLabel: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  accountKind: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  balanceBlock: {
    gap: 5,
  },
  balanceLabel: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    opacity: 0.82,
  },
  balanceAmount: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '800',
  },
});
