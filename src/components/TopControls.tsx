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
  onlineCount: number;
  onLocationSelect: (lat: number, lng: number, zoom: number, isCity?: boolean, cityObj?: City) => void;
  onThemeToggle: () => void;
  onFindMe: () => void;
}

export default function TopControls({
  isDark, bgColor, textColor, panelShadow, borderColor,
  currentCity, onLocationSelect, onThemeToggle, onFindMe, onlineCount // <-- добавили
}: TopControlsProps) {

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [streetResults, setStreetResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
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

  // Поиск улиц через Photon (быстрый бесплатный API, заточенный под автодополнение)
  useEffect(() => {
    if (searchQuery.length < 3) {
      setStreetResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        // Передаем координаты текущего города, чтобы поиск приоритетно искал рядом
        const lat = currentCity.center[0];
        const lon = currentCity.center[1];
        const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(searchQuery)}&lat=${lat}&lon=${lon}&limit=5&lang=ru`);
        const data = await res.json();

        // Photon возвращает данные в формате GeoJSON (features)
        setStreetResults(data.features || []);
      } catch (e) {
        console.error("Ошибка поиска улиц", e);
      } finally {
        setIsSearching(false);
      }
    }, 400); // Немного уменьшили задержку для скорости

    return () => clearTimeout(timer);
  }, [searchQuery, currentCity]);

  // Фильтруем города по введенному тексту (мгновенно)
  const filteredCities = ALL_CITIES.filter(c =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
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

        {isOpen && (
          <div style={{ marginTop: '8px', width: '320px', backgroundColor: bgColor, borderRadius: '12px', boxShadow: panelShadow, border: `1px solid ${borderColor}`, overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '400px' }}>
            <div style={{ padding: '8px', borderBottom: `1px solid ${borderColor}` }}>
              <input
                type="text"
                autoFocus
                placeholder="Поиск города или улицы..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '8px', border: 'none', backgroundColor: isDark ? '#333' : '#f0f0f0', color: textColor, outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ overflowY: 'auto' }}>
              {/* 1. Сначала показываем города (если есть совпадения) */}
              {filteredCities.length > 0 && (
                <div style={{ padding: '8px 12px 4px', fontSize: '11px', color: textColor, opacity: 0.6, fontWeight: 'bold' }}>ГОРОДА</div>
              )}
              {filteredCities.map(city => (
                <div
                  key={city.name}
                  onClick={() => { onLocationSelect(city.center[0], city.center[1], 14, true, city); setIsOpen(false); }}
                  style={{ padding: '10px 12px', cursor: 'pointer', color: textColor, borderBottom: `1px solid ${borderColor}`, transition: 'background 0.2s' }}
                  onMouseOver={(e) => e.currentTarget.style.backgroundColor = isDark ? '#333' : '#f5f5f5'}
                  onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                >
                  🏙️ {city.name}
                </div>
              ))}

              {/* 2. Потом показываем улицы */}
              {isSearching && <div style={{ padding: '12px', color: textColor, textAlign: 'center', opacity: 0.6 }}>Ищем улицы...</div>}

              {!isSearching && streetResults.length > 0 && (
                <div style={{ padding: '8px 12px 4px', fontSize: '11px', color: textColor, opacity: 0.6, fontWeight: 'bold' }}>УЛИЦЫ И АДРЕСА</div>
              )}
              {streetResults.map((place: any, idx: number) => {
                const streetName = place.properties.name || place.properties.street || "Неизвестный адрес";
                const cityName = place.properties.city || place.properties.town || "";

                return (
                  <div
                    key={idx}
                    onClick={() => { onLocationSelect(place.geometry.coordinates[1], place.geometry.coordinates[0], 17); setIsOpen(false); }}
                    style={{ padding: '10px 12px', cursor: 'pointer', color: textColor, borderBottom: `1px solid ${borderColor}`, transition: 'background 0.2s' }}
                    onMouseOver={(e) => e.currentTarget.style.backgroundColor = isDark ? '#333' : '#f5f5f5'}
                    onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                  >
                    📍 {streetName} {cityName && <span style={{ opacity: 0.5, fontSize: '12px' }}>({cityName})</span>}
                  </div>
                );
              })}

              {/* Если ничего не найдено */}
              {searchQuery.length >= 3 && !isSearching && filteredCities.length === 0 && streetResults.length === 0 && (
                <div style={{ padding: '12px', color: textColor, textAlign: 'center', opacity: 0.6 }}>Ничего не найдено</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Кнопки справа */}
      <div style={{ position: 'absolute', right: '16px', top: '100px', zIndex: 1000, display: 'flex', flexDirection: 'column', gap: '10px' }}>

        {/* НОВЫЙ ИНДИКАТОР ОНЛАЙНА */}
        <div style={{
          backgroundColor: bgColor, color: textColor, padding: '10px', borderRadius: '50%',
          boxShadow: panelShadow, display: 'flex', flexDirection: 'column', alignItems: 'center',
          fontWeight: 'bold', fontSize: '12px'
        }} title="Пользователей онлайн">
          <span style={{ fontSize: '16px' }}>👁️</span>
          {onlineCount}
        </div>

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