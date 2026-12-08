import React, { createContext, useCallback, useContext, useState } from 'react';

export type CardFaceStyle = 'jumbo' | 'classic';

export interface CardPrefs {
  cardStyle: CardFaceStyle;
}

const STORAGE_KEY = 'cromma_card_prefs';

const DEFAULT_PREFS: CardPrefs = {
  cardStyle: 'jumbo',
};

function loadCardPrefs(): CardPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<CardPrefs>;
    return {
      cardStyle: parsed.cardStyle === 'classic' ? 'classic' : 'jumbo',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

interface CardPrefsContextValue {
  prefs: CardPrefs;
  updatePrefs: (patch: Partial<CardPrefs>) => void;
}

const CardPrefsContext = createContext<CardPrefsContextValue>({
  prefs: DEFAULT_PREFS,
  updatePrefs: () => {},
});

export const CardPrefsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<CardPrefs>(loadCardPrefs);

  const updatePrefs = useCallback((patch: Partial<CardPrefs>) => {
    setPrefs((prev) => {
      const next: CardPrefs = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  return (
    <CardPrefsContext.Provider value={{ prefs, updatePrefs }}>
      {children}
    </CardPrefsContext.Provider>
  );
};

export function useCardPrefs(): CardPrefsContextValue {
  return useContext(CardPrefsContext);
}
