'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';

interface HeroRevealContextValue {
  heroRevealed: boolean;
  setHeroRevealed: (revealed: boolean) => void;
}

const HeroRevealContext = createContext<HeroRevealContextValue>({
  heroRevealed: true,
  setHeroRevealed: () => undefined,
});

export function HeroRevealProvider({ children }: { children: ReactNode }) {
  const [heroRevealed, setHeroRevealed] = useState(false);
  return (
    <HeroRevealContext.Provider value={{ heroRevealed, setHeroRevealed }}>
      {children}
    </HeroRevealContext.Provider>
  );
}

export function useHeroReveal() {
  return useContext(HeroRevealContext);
}
