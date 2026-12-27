import { useCallback, useEffect, useState } from 'react';
import {
  isSoundEnabled,
  playUiClick,
  setSoundEnabled,
  subscribeSoundEnabled,
} from '../engine/soundEngine';

export function useSoundToggle() {
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());

  useEffect(() => subscribeSoundEnabled(setSoundOn), []);

  const toggleSound = useCallback(() => {
    const next = !isSoundEnabled();
    setSoundEnabled(next);
    if (next) playUiClick();
  }, []);

  return { soundOn, toggleSound };
}
