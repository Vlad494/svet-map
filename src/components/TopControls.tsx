'use client';

import { CityKey } from '@/types';
import { CITIES } from '@/lib/mapUtils';

interface TopControlsProps {
  isDark: boolean;
  bgColor: string;
  textColor: string;
  panelShadow: string;
  currentCity: CityKey;
  onCityChange: (city: CityKey) => void;
  onThemeToggle: () => void;
  onFindMe: () => void;
}

export default function TopControls({ isDark, bgColor, textColor, panelShadow, currentCity, onCityChange, onThemeToggle, onFindMe }: TopControlsProps) {
  return (
    <>
      <div style={{ position: 'absolute', top: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 1000, backgroundColor: bgColor, padding: '8px 16px', borderRadius: '20px', boxShadow: panelShadow }}>
        <select
          style={{ colorScheme: isDark ? 'dark' : 'light', border: 'none', background: 'transparent', fontWeight: 'bold', outline: 'none', cursor: 'pointer', color: textColor }}
          value={currentCity}
          onChange={(e) => onCityChange(e.target.value as CityKey)}
        >
          <option value="simferopol">Симферополь</option>
          <option value="krasnodar">Краснодар</option>
        </select>
      </div>

      <div style={{ position: 'absolute', right: '16px', top: '100px', zIndex: 1000, display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <button onClick={onThemeToggle} style={{ backgroundColor: bgColor, color: textColor, padding: '12px', borderRadius: '50%', boxShadow: panelShadow, border: 'none', cursor: 'pointer', fontSize: '20px' }}>
          {isDark ? '☀️' : '🌙'}
        </button>
        <button onClick={onFindMe} style={{ backgroundColor: bgColor, color: textColor, padding: '12px', borderRadius: '50%', boxShadow: panelShadow, border: 'none', cursor: 'pointer', fontSize: '20px' }}>
          🎯
        </button>
      </div>
    </>
  );
}