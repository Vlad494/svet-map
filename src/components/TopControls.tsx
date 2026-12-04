'use client';

import { useState, useRef, useEffect } from 'react';
import { City, ALL_CITIES } from '@/lib/cities';

interface TopControlsProps {
  isDark: boolean;
  bgColor: string;
  textColor: string;
  panelShadow: string;
  borderColor: string;
  currentCity: City;
  onCityChange: (city: City) => void;
  onThemeToggle: () => void;
  onFindMe: () => void;
}

export default function TopControls({
  isDark, bgColor, textColor, panelShadow, borderColor,
  currentCity, onCityChange, onThemeToggle, onFindMe
}: TopControlsProps) {

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Закрываем список при клике вне его
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Фильтруем города по введенному тексту
  const filteredCities = ALL_CITIES.filter(c =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      {/* Поисковая панель городов (по центру сверху) */}
      <div
        ref={dropdownRef}
        style={{ position: 'absolute', top: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 1000, display: 'flex', flexDirection: 'column', alignItems: 'center' }}
      >
        <button
          onClick={() => { setIsOpen(!isOpen); setSearchQuery(''); }}
          style={{ backgroundColor: bgColor, padding: '8px 16px', borderRadius: '20px', boxShadow: panelShadow, border: 'none', fontWeight: 'bold', cursor: 'pointer', color: textColor, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px' }}
        >
          {currentCity.name} <span style={{ fontSize: '10px' }}>▼</span>
        </button>

        {/* Выпадающий список с поиском */}
        {isOpen && (
          <div style={{ marginTop: '8px', width: '280px', backgroundColor: bgColor, borderRadius: '12px', boxShadow: panelShadow, border: `1px solid ${borderColor}`, overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '300px' }}>
            <div style={{ padding: '8px', borderBottom: `1px solid ${borderColor}` }}>
              <input
                type="text"
                autoFocus
                placeholder="Поиск города..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '8px', border: 'none', backgroundColor: isDark ? '#333' : '#f0f0f0', color: textColor, outline: 'none', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ overflowY: 'auto' }}>
              {filteredCities.length === 0 ? (
                <div style={{ padding: '12px', color: textColor, textAlign: 'center', opacity: 0.6 }}>Не найдено</div>
              ) : (
                filteredCities.map(city => (
                  <div
                    key={city.name}
                    onClick={() => { onCityChange(city); setIsOpen(false); }}
                    style={{ padding: '12px', cursor: 'pointer', color: textColor, borderBottom: `1px solid ${borderColor}`, transition: 'background 0.2s' }}
                    onMouseOver={(e) => e.currentTarget.style.backgroundColor = isDark ? '#333' : '#f5f5f5'}
                    onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                  >
                    {city.name}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Кнопки справа */}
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