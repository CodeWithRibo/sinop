import { createContext, useCallback, useContext, useMemo, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

import {
  designTokens,
  getDesignTokens,
  type DesignTokenSet,
  type ResolvedTheme,
  type ThemePalette,
  type ThemePreference,
} from '@/constants/design-system';
import { updateUserMeta, useUserMeta } from '@/db';

type DesignSystemValue = {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  palette: ThemePalette;
  tokens: DesignTokenSet;
  hideBalances: boolean;
  setPreference: (preference: ThemePreference) => Promise<void>;
  setPalette: (palette: ThemePalette) => Promise<void>;
  setHideBalances: (hidden: boolean) => Promise<void>;
};

const defaultValue: DesignSystemValue = {
  preference: 'dark',
  resolvedTheme: 'dark',
  palette: 'forest',
  tokens: designTokens.dark,
  hideBalances: false,
  setPreference: async () => {
    throw new Error('DesignSystemProvider is not mounted.');
  },
  setPalette: async () => {
    throw new Error('DesignSystemProvider is not mounted.');
  },
  setHideBalances: async () => {
    throw new Error('DesignSystemProvider is not mounted.');
  },
};

const DesignSystemContext = createContext<DesignSystemValue>(defaultValue);

export function DesignSystemProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const meta = useUserMeta();
  const systemScheme = useColorScheme();
  const preference = meta.data?.themePreference ?? 'dark';
  const palette = meta.data?.themePalette ?? 'forest';
  const resolvedTheme: ResolvedTheme =
    preference === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : preference;
  const hideBalances = meta.data?.hideBalances ?? false;

  const setPreference = useCallback(
    async (nextPreference: ThemePreference) => {
      await updateUserMeta(db, { themePreference: nextPreference });
    },
    [db]
  );
  const setPalette = useCallback(
    async (nextPalette: ThemePalette) => {
      await updateUserMeta(db, { themePalette: nextPalette });
    },
    [db]
  );
  const setHideBalances = useCallback(
    async (hidden: boolean) => {
      await updateUserMeta(db, { hideBalances: hidden });
    },
    [db]
  );
  const value = useMemo(
    () => ({
      preference,
      resolvedTheme,
      palette,
      tokens: getDesignTokens(resolvedTheme, palette),
      hideBalances,
      setPreference,
      setPalette,
      setHideBalances,
    }),
    [preference, resolvedTheme, palette, hideBalances, setPreference, setPalette, setHideBalances]
  );

  return <DesignSystemContext.Provider value={value}>{children}</DesignSystemContext.Provider>;
}

export function useDesignSystem(): DesignSystemValue {
  return useContext(DesignSystemContext);
}
