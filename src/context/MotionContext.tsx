import React, { createContext, useContext, useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';

interface MotionPreferenceContextValue {
  animationsEnabled: boolean;
  toggleAnimations: () => void;
}

const STORAGE_KEY = 'mediadmin_animations_enabled';

const MotionPreferenceContext = createContext<MotionPreferenceContextValue>({
  animationsEnabled: true,
  toggleAnimations: () => {},
});

export function useMotionPreference() {
  return useContext(MotionPreferenceContext);
}

export function MotionPreferenceProvider({ children }: { children: React.ReactNode }) {
  const [animationsEnabled, setAnimationsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'false') return false;
      if (saved === 'true') return true;
      if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        return false;
      }
      return true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(animationsEnabled));
    } catch {
      // ignore storage errors
    }
    if (animationsEnabled) {
      document.documentElement.classList.remove('reduced-motion');
    } else {
      document.documentElement.classList.add('reduced-motion');
    }
  }, [animationsEnabled]);

  const toggleAnimations = () => setAnimationsEnabled((prev) => !prev);

  return (
    <MotionPreferenceContext.Provider value={{ animationsEnabled, toggleAnimations }}>
      <MotionConfig reducedMotion={animationsEnabled ? 'user' : 'always'}>
        {children}
      </MotionConfig>
    </MotionPreferenceContext.Provider>
  );
}
