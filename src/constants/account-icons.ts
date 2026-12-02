import type { ComponentProps } from 'react';
import { SymbolView } from 'expo-symbols';

import type { AccountIcon, PresetAccountIcon } from '@/db';

export type AccountIconOption = {
  value: PresetAccountIcon;
  label: string;
  symbol: NonNullable<ComponentProps<typeof SymbolView>['name']>;
};

export const accountIconOptions: AccountIconOption[] = [
  { value: 'account_balance_wallet', label: 'Wallet', symbol: { ios: 'wallet.bifold.fill', android: 'account_balance_wallet', web: 'account_balance_wallet' } },
  { value: 'credit_card', label: 'Card', symbol: { ios: 'creditcard.fill', android: 'credit_card', web: 'credit_card' } },
  { value: 'payments', label: 'Payments', symbol: { ios: 'banknote.fill', android: 'payments', web: 'payments' } },
  { value: 'account_balance', label: 'Bank', symbol: { ios: 'building.columns.fill', android: 'account_balance', web: 'account_balance' } },
  { value: 'phone_android', label: 'Phone', symbol: { ios: 'iphone', android: 'phone_android', web: 'phone_android' } },
  { value: 'verified_user', label: 'Shield', symbol: { ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' } },
  { value: 'savings', label: 'Savings', symbol: { ios: 'dollarsign.circle.fill', android: 'savings', web: 'savings' } },
  { value: 'home', label: 'Home', symbol: { ios: 'house.fill', android: 'home', web: 'home' } },
  { value: 'business', label: 'Business', symbol: { ios: 'building.2.fill', android: 'business', web: 'business' } },
  { value: 'directions_car', label: 'Car', symbol: { ios: 'car.fill', android: 'directions_car', web: 'directions_car' } },
  { value: 'flight', label: 'Travel', symbol: { ios: 'airplane', android: 'flight', web: 'flight' } },
  { value: 'public', label: 'Global', symbol: { ios: 'globe', android: 'public', web: 'public' } },
  { value: 'redeem', label: 'Gift', symbol: { ios: 'gift.fill', android: 'redeem', web: 'redeem' } },
  { value: 'work', label: 'Work', symbol: { ios: 'briefcase.fill', android: 'work', web: 'work' } },
  { value: 'train', label: 'Transit', symbol: { ios: 'tram.fill', android: 'train', web: 'train' } },
  { value: 'eco', label: 'Nature', symbol: { ios: 'leaf.fill', android: 'eco', web: 'eco' } },
  { value: 'storefront', label: 'Store', symbol: { ios: 'storefront.fill', android: 'storefront', web: 'storefront' } },
  { value: 'school', label: 'Education', symbol: { ios: 'graduationcap.fill', android: 'school', web: 'school' } },
  { value: 'favorite', label: 'Personal', symbol: { ios: 'heart.fill', android: 'favorite', web: 'favorite' } },
  { value: 'restaurant', label: 'Food', symbol: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' } },
  { value: 'shopping_cart', label: 'Shopping', symbol: { ios: 'cart.fill', android: 'shopping_cart', web: 'shopping_cart' } },
  { value: 'shopping_bag', label: 'Bag', symbol: { ios: 'bag.fill', android: 'shopping_bag', web: 'shopping_bag' } },
  { value: 'build', label: 'Tools', symbol: { ios: 'wrench.and.screwdriver.fill', android: 'build', web: 'build' } },
  { value: 'fitness_center', label: 'Fitness', symbol: { ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' } },
  { value: 'sports_esports', label: 'Games', symbol: { ios: 'gamecontroller.fill', android: 'sports_esports', web: 'sports_esports' } },
  { value: 'bar_chart', label: 'Investing', symbol: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' } },
  { value: 'medical_services', label: 'Health', symbol: { ios: 'cross.case.fill', android: 'medical_services', web: 'medical_services' } },
  { value: 'directions_boat', label: 'Boat', symbol: { ios: 'ferry.fill', android: 'directions_boat', web: 'directions_boat' } },
  { value: 'pedal_bike', label: 'Bike', symbol: { ios: 'bicycle', android: 'pedal_bike', web: 'pedal_bike' } },
  { value: 'attach_money', label: 'Money', symbol: { ios: 'dollarsign', android: 'attach_money', web: 'attach_money' } },
];

export function getAccountIconSymbol(icon: AccountIcon): AccountIconOption['symbol'] {
  if (icon.startsWith('image:')) return accountIconOptions[0].symbol;
  return accountIconOptions.find((option) => option.value === icon)?.symbol ??
    accountIconOptions[0].symbol;
}

export function getAccountIconImageUri(icon: AccountIcon): string | null {
  return icon.startsWith('image:') ? icon.slice('image:'.length) : null;
}
