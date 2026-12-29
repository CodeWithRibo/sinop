import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { File, Paths } from 'expo-file-system';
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

const PINK_PALETTE_FILE_NAME = 'sinop-palette-override.txt';

function readPaletteOverride(): ThemePalette | null {
  if (Platform.OS === 'web') return null;
  try {
    const file = new File(Paths.document, PINK_PALETTE_FILE_NAME);
    if (!file.exists) return null;
    const value = file.textSync().trim();
    return value === 'pink' ? 'pink' : null;
  } catch {
    return null;
  }
}

function writePaletteOverride(palette: ThemePalette): void {
  if (Platform.OS === 'web') return;
  try {
    const file = new File(Paths.document, PINK_PALETTE_FILE_NAME);
    if (palette === 'pink') {
      file.write('pink');
    } else if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore override persistence errors
  }
}

export function DesignSystemProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const meta = useUserMeta();
  const systemScheme = useColorScheme();
  const [paletteOverride, setPaletteOverride] = useState<ThemePalette | null>(() =>
    readPaletteOverride()
  );

  useEffect(() => {
    setPaletteOverride(readPaletteOverride());
  }, []);

  const preference = meta.data?.themePreference ?? 'dark';
  const palette: ThemePalette = paletteOverride ?? meta.data?.themePalette ?? 'forest';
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
      if (nextPalette === 'pink') {
        writePaletteOverride('pink');
        setPaletteOverride('pink');
        return;
      }
      writePaletteOverride(nextPalette);
      setPaletteOverride(null);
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
