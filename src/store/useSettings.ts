import { useCallback, useEffect, useState } from 'react';
import { applySettings, loadSettings, saveSettings } from './settings';
import type { Settings } from './settings';

/**
 * Settings as React state, kept in sync with storage and the DOM.
 *
 * Applying happens in an effect rather than in the setter so the attributes are
 * correct on first paint too, not only after the first change.
 */
export function useSettings() {
  const [settings, setSettings] = useState<Settings>(loadSettings);

  useEffect(() => {
    applySettings(settings);
    saveSettings(settings);
  }, [settings]);

  const update = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((current) => ({ ...current, [key]: value }));
  }, []);

  return { settings, update };
}
