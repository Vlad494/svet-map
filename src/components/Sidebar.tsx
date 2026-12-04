'use client';

import { Report } from '@/types';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  bgColor: string;
  textColor: string;
  borderColor: string;
  panelShadow: string;
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  filterType: string;
  setFilterType: (val: any) => void;
  filteredJournal: Report[];
  onReportClick: (lat: number, lng: number) => void;
}

export default function Sidebar({
  isOpen, onClose, isDark, bgColor, textColor, borderColor, panelShadow,
  searchQuery, setSearchQuery, filterType, setFilterType, filteredJournal, onReportClick
}: SidebarProps) {
  return (
    <div style={{
      width: isOpen ? '340px' : '0px', transition: 'width 0.3s ease', backgroundColor: bgColor,
      zIndex: 2000, boxShadow: isOpen ? panelShadow : 'none', display: 'flex', flexDirection: 'column',
      overflow: 'hidden', borderRight: `1px solid ${borderColor}`
    }}>
      <div style={{ padding: '16px', borderBottom: `1px solid ${borderColor}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, color: textColor, fontSize: '18px' }}>📖 Журнал ({filteredJournal.length})</h3>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: textColor, cursor: 'pointer', fontSize: '20px' }}>✕</button>
      </div>

      <div style={{ padding: '12px', borderBottom: `1px solid ${borderColor}`, display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <input
          type="text" placeholder="Поиск по улице..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
          style={{ width: '100%', padding: '8px', borderRadius: '8px', border: `1px solid ${borderColor}`, backgroundColor: 'transparent', color: textColor, fontSize: '14px', boxSizing: 'border-box' }}
        />
        <select
          value={filterType} onChange={(e) => setFilterType(e.target.value)}
          style={{ width: '100%', padding: '8px', borderRadius: '8px', border: `1px solid ${borderColor}`, backgroundColor: bgColor, color: textColor, fontSize: '14px', outline: 'none' }}
        >
          <option value="all">Все события</option>
          <option value="power_off">⚡ Света нет</option>
          <option value="power_on">⚡ Свет есть</option>
          <option value="water_off">💧 Воды нет</option>
          <option value="water_on">💧 Вода есть</option>
        </select>
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {filteredJournal.length === 0 ? (
          <p style={{ color: textColor, textAlign: 'center', opacity: 0.6, marginTop: '20px' }}>Ничего не найдено</p>
        ) : (
          filteredJournal.map((r, i) => (
            <div key={i} onClick={() => onReportClick(r.lat, r.lng)}
              style={{ padding: '12px 16px', borderBottom: `1px solid ${borderColor}`, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '4px', transition: 'background 0.2s' }}
              onMouseOver={(e) => e.currentTarget.style.backgroundColor = isDark ? '#333' : '#f5f5f5'}
              onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', color: textColor, fontWeight: 'bold', fontSize: '14px' }}>
                <span>{r.type === 'power' ? '⚡ Свет' : '💧 Вода'}: {r.status === 'off' ? 'Нет' : 'Есть'}</span>
                <span style={{ fontSize: '12px', opacity: 0.7 }}>{new Date(r.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <span style={{ color: textColor, fontSize: '13px', fontWeight: '500', opacity: 0.9 }}>📍 {r.street || "Адрес определяется..."}</span>
              {r.comment && <span style={{ color: textColor, fontSize: '13px', fontStyle: 'italic', opacity: 0.7 }}>"{r.comment}"</span>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}