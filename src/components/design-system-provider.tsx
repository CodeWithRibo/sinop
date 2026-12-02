import { createContext, useCallback, useContext, useMemo, type PropsWithChildren } from 'react';
import { useSQLiteContext } from 'expo-sqlite';

import {
  designTokens,
  type DesignTokenSet,
  type ThemePreference,
} from '@/constants/design-system';
import { updateUserMeta, useUserMeta } from '@/db';

type DesignSystemValue = {
  preference: ThemePreference;
  tokens: DesignTokenSet;
  hideBalances: boolean;
  setPreference: (preference: ThemePreference) => Promise<void>;
  setHideBalances: (hidden: boolean) => Promise<void>;
};

const defaultValue: DesignSystemValue = {
  preference: 'dark',
  tokens: designTokens.dark,
  hideBalances: false,
  setPreference: async () => {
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
  const preference = meta.data?.themePreference ?? 'dark';
  const hideBalances = meta.data?.hideBalances ?? false;

  const setPreference = useCallback(
    async (nextPreference: ThemePreference) => {
      await updateUserMeta(db, { themePreference: nextPreference });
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
      tokens: designTokens[preference],
      hideBalances,
      setPreference,
      setHideBalances,
    }),
    [preference, hideBalances, setPreference, setHideBalances]
  );

  return <DesignSystemContext.Provider value={value}>{children}</DesignSystemContext.Provider>;
}

export function useDesignSystem(): DesignSystemValue {
  return useContext(DesignSystemContext);
}
