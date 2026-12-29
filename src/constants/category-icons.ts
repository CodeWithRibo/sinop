import type { ComponentProps } from 'react';
import type { SymbolView } from 'expo-symbols';

type SymbolName = NonNullable<ComponentProps<typeof SymbolView>['name']>;

const categorySymbols: Record<string, SymbolName> = {
  account_balance_wallet: { ios: 'wallet.bifold.fill', android: 'account_balance_wallet', web: 'account_balance_wallet' },
  account_balance: { ios: 'building.columns.fill', android: 'account_balance', web: 'account_balance' },
  bar_chart: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
  bolt: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' },
  business: { ios: 'building.2.fill', android: 'business', web: 'business' },
  credit_card: { ios: 'creditcard.fill', android: 'credit_card', web: 'credit_card' },
  directions_bus: { ios: 'bus.fill', android: 'directions_bus', web: 'directions_bus' },
  directions_car: { ios: 'car.fill', android: 'directions_car', web: 'directions_car' },
  favorite: { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
  fitness_center: { ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' },
  flight: { ios: 'airplane', android: 'flight', web: 'flight' },
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  laptop: { ios: 'laptopcomputer', android: 'laptop', web: 'laptop' },
  more_horiz: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  paid: { ios: 'percent', android: 'paid', web: 'paid' },
  payments: { ios: 'banknote.fill', android: 'payments', web: 'payments' },
  pie_chart: { ios: 'chart.pie.fill', android: 'pie_chart', web: 'pie_chart' },
  receipt_long: { ios: 'receipt', android: 'receipt_long', web: 'receipt_long' },
  redeem: { ios: 'gift.fill', android: 'redeem', web: 'redeem' },
  refresh: { ios: 'arrow.uturn.backward', android: 'refresh', web: 'refresh' },
  restaurant: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
  savings: { ios: 'dollarsign.circle.fill', android: 'savings', web: 'savings' },
  school: { ios: 'graduationcap.fill', android: 'school', web: 'school' },
  shopping_bag: { ios: 'bag.fill', android: 'shopping_bag', web: 'shopping_bag' },
  smartphone: { ios: 'iphone', android: 'smartphone', web: 'smartphone' },
  sports_esports: { ios: 'gamecontroller.fill', android: 'sports_esports', web: 'sports_esports' },
  work: { ios: 'briefcase.fill', android: 'work', web: 'work' },
  apps: { ios: 'circle.grid.2x2.fill', android: 'apps', web: 'apps' },
};

export function getCategoryIconSymbol(icon: string): SymbolName {
  return categorySymbols[icon] ?? categorySymbols.apps;
}
