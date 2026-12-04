'use client';

import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Circle, Popup, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase, ensureAnonUser } from '@/lib/supabase';

type Report = { id: string; type: 'power' | 'water'; status: 'off' | 'on'; lat: number; lng: number; created_at: string; comment: string | null; street: string | null; };
type Cluster = { lat: number; lng: number; count: number; type: 'power' | 'water'; status: 'off' | 'on'; latestTime: string; comment: string | null; street: string | null; };

const CITIES = {
  simferopol: { name: 'Симферополь', center: [44.9521, 34.1024] as [number, number] },
  krasnodar: { name: 'Краснодар', center: [45.0355, 38.9753] as [number, number] },
};

const DEFAULT_ZOOM = 14;
const CLUSTER_RADIUS_METERS = 500;
const ZONE_RADIUS_METERS = 200;

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click(e) { onPick(e.latlng.lat, e.latlng.lng); } });
  return null;
}

function MapController({ center, zoom }: { center: [number, number]; zoom?: number }) {
  const map = useMap();
  useEffect(() => { map.flyTo(center, zoom || map.getZoom(), { animate: true }); }, [center, zoom, map]);
  return null;
}

function getDistanceFromLatLonInM(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Функция получения названия улицы через бесплатный API OpenStreetMap
async function getStreetName(lat: number, lng: number) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
      headers: { 'Accept-Language': 'ru' }
    });
    const data = await res.json();
    return data.address?.road || data.address?.pedestrian || data.address?.suburb || "Неизвестная улица";
  } catch (e) {
    return "Улица не определена";
  }
}

export default function Map() {
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [recentReports, setRecentReports] = useState<Report[]>([]);
  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(null);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);

  // UI состояния
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [isJournalOpen, setIsJournalOpen] = useState(true);
  const [currentCity, setCurrentCity] = useState<keyof typeof CITIES>('simferopol');
  const [mapCenter, setMapCenter] = useState<[number, number]>(CITIES.simferopol.center);
  const [flyToZoom, setFlyToZoom] = useState<number>(14);

  const isDark = theme === 'dark';
  const bgColor = isDark ? 'rgba(25, 25, 25, 0.95)' : 'rgba(255, 255, 255, 0.95)';
  const textColor = isDark ? '#ffffff' : '#333333';
  const panelShadow = isDark ? '0 4px 12px rgba(0,0,0,0.5)' : '0 4px 12px rgba(0,0,0,0.1)';
  const borderColor = isDark ? '#333' : '#eee';

  useEffect(() => {
    (async () => {
      await ensureAnonUser();
      await loadReports();
      setLoading(false);
    })();
  }, []);

  async function loadReports() {
    const since = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase.from('reports').select('*').gte('created_at', since).order('created_at', { ascending: false }).limit(1000);
    if (error) { console.error(error); return; }

    const rawReports = data as Report[];
    setRecentReports(rawReports);

    const newClusters: Cluster[] = [];
    rawReports.forEach(report => {
      const existingCluster = newClusters.find(c => c.type === report.type && c.status === report.status && getDistanceFromLatLonInM(c.lat, c.lng, report.lat, report.lng) < CLUSTER_RADIUS_METERS);
      if (existingCluster) {
        existingCluster.count += 1;
        if (report.comment) existingCluster.comment = report.comment;
      } else {
        newClusters.push({ lat: report.lat, lng: report.lng, count: 1, type: report.type, status: report.status, latestTime: report.created_at, comment: report.comment, street: report.street });
      }
    });
    setClusters(newClusters);
  }

  async function sendReport(type: 'power' | 'water', status: 'off' | 'on') {
    if (!picked) return;
    const lastReport = localStorage.getItem('last_report_time');
    if (lastReport && Date.now() - parseInt(lastReport) < 2 * 60 * 1000) {
      alert('Пожалуйста, подождите 2 минуты перед следующей отметкой.');
      return;
    }

    setSending(true);
    try {
      const user = await ensureAnonUser();
      // Получаем название улицы перед отправкой
      const street = await getStreetName(picked.lat, picked.lng);

      await supabase.from('reports').insert({
        user_id: user.id, type, status, lat: picked.lat, lng: picked.lng,
        comment: comment.trim() || null, street
      });
      localStorage.setItem('last_report_time', Date.now().toString());
      setPicked(null); setComment(''); await loadReports();
    } catch (e) {
      console.error(e); alert('Не удалось отправить.');
    } finally { setSending(false); }
  }

  function findMe() {
    if (!navigator.geolocation) return alert("Нет геолокации");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: [number, number] = [position.coords.latitude, position.coords.longitude];
        setMapCenter(coords); setPicked({ lat: coords[0], lng: coords[1] }); setFlyToZoom(16);
      },
      () => alert("Не удалось определить местоположение.")
    );
  }

  const handleJournalClick = (lat: number, lng: number) => {
    setMapCenter([lat, lng]);
    setFlyToZoom(16);
  };

  if (loading) return <div style={{ display: 'flex', height: '100vh', justifyContent: 'center', alignItems: 'center', backgroundColor: isDark ? '#121212' : '#fff', color: textColor }}>Загружаем...</div>;

  return (
    <div style={{ position: 'relative', height: '100vh', width: '100vw', overflow: 'hidden', backgroundColor: isDark ? '#121212' : '#f0f0f0', display: 'flex' }}>

      {/* 📖 ЛЕВАЯ ПАНЕЛЬ (ЖУРНАЛ) */}
      <div style={{
        width: isJournalOpen ? '320px' : '0px',
        transition: 'width 0.3s ease',
        backgroundColor: bgColor,
        zIndex: 2000,
        boxShadow: isJournalOpen ? panelShadow : 'none',
        display: 'flex', flexDirection: 'column',
        overflow: 'hidden',
        borderRight: `1px solid ${borderColor}`
      }}>
        <div style={{ padding: '16px', borderBottom: `1px solid ${borderColor}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, color: textColor, fontSize: '18px' }}>📖 Журнал</h3>
          <button onClick={() => setIsJournalOpen(false)} style={{ background: 'none', border: 'none', color: textColor, cursor: 'pointer', fontSize: '20px' }}>✕</button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }}>
          {recentReports.length === 0 ? (
            <p style={{ color: textColor, textAlign: 'center', opacity: 0.6, marginTop: '20px' }}>Пока нет событий</p>
          ) : (
            recentReports.map((r, i) => (
              <div
                key={i}
                onClick={() => handleJournalClick(r.lat, r.lng)}
                style={{ padding: '12px 16px', borderBottom: `1px solid ${borderColor}`, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '4px', transition: 'background 0.2s' }}
                onMouseOver={(e) => e.currentTarget.style.backgroundColor = isDark ? '#333' : '#f5f5f5'}
                onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', color: textColor, fontWeight: 'bold', fontSize: '14px' }}>
                  <span>{r.type === 'power' ? '⚡ Свет' : '💧 Вода'}: {r.status === 'off' ? 'Нет' : 'Есть'}</span>
                  <span style={{ fontSize: '12px', opacity: 0.7 }}>{new Date(r.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <span style={{ color: textColor, fontSize: '13px', fontWeight: '500', opacity: 0.9 }}>
                  📍 {r.street || "Адрес определяется..."}
                </span>
                {r.comment && <span style={{ color: textColor, fontSize: '13px', fontStyle: 'italic', opacity: 0.7 }}>"{r.comment}"</span>}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Кнопка открытия журнала (если он закрыт) */}
      {!isJournalOpen && (
        <button onClick={() => setIsJournalOpen(true)} style={{ position: 'absolute', left: '16px', top: '16px', zIndex: 2000, backgroundColor: bgColor, color: textColor, padding: '12px', borderRadius: '12px', boxShadow: panelShadow, border: 'none', cursor: 'pointer', fontSize: '18px' }}>
          📖 Открыть журнал
        </button>
      )}

      {/* Сама карта */}
      <div style={{ flex: 1, position: 'relative' }}>

        {/* Верхняя панель (Город) */}
        <div style={{ position: 'absolute', top: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 1000, backgroundColor: bgColor, padding: '8px 16px', borderRadius: '20px', boxShadow: panelShadow }}>
          <select style={{ border: 'none', background: 'transparent', fontWeight: 'bold', outline: 'none', cursor: 'pointer', color: textColor }} value={currentCity} onChange={(e) => {
            const city = e.target.value as keyof typeof CITIES;
            setCurrentCity(city); setMapCenter(CITIES[city].center); setFlyToZoom(14);
          }}>
            <option value="simferopol">Симферополь</option>
            <option value="krasnodar">Краснодар</option>
          </select>
        </div>

        {/* Панель инструментов (Справа) */}
        <div style={{ position: 'absolute', right: '16px', top: '100px', zIndex: 1000, display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <button onClick={() => setTheme(isDark ? 'light' : 'dark')} style={{ backgroundColor: bgColor, color: textColor, padding: '12px', borderRadius: '50%', boxShadow: panelShadow, border: 'none', cursor: 'pointer', fontSize: '20px' }}>
            {isDark ? '☀️' : '🌙'}
          </button>
          <button onClick={findMe} style={{ backgroundColor: bgColor, color: textColor, padding: '12px', borderRadius: '50%', boxShadow: panelShadow, border: 'none', cursor: 'pointer', fontSize: '20px' }}>
            🎯
          </button>
        </div>

        {/* CSS-фильтр для темной карты */}
        <style>{`
          .dark-map .leaflet-tile-pane {
            filter: invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%);
          }
        `}</style>

        <MapContainer
          className={isDark ? 'dark-map' : ''}
          center={mapCenter}
          zoom={DEFAULT_ZOOM}
          style={{ height: '100%', width: '100%' }}
          zoomControl={false}
        >
          <TileLayer attribution='🇷🇺 &copy; OpenStreetMap' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <MapController center={mapCenter} zoom={flyToZoom} />
          <ClickHandler onPick={(lat, lng) => setPicked({ lat, lng })} />

          {clusters.map((c, index) => {
            const isConfirmed = c.count >= 2;
            const color = c.status === 'off' ? '#ef4444' : '#22c55e';
            return (
              <Circle key={index} center={[c.lat, c.lng]} radius={isConfirmed ? ZONE_RADIUS_METERS : 30}
                pathOptions={{ color: isConfirmed ? color : '#9ca3af', fillColor: isConfirmed ? color : '#9ca3af', fillOpacity: isConfirmed ? 0.4 : 0.7, weight: isConfirmed ? 2 : 1 }}>
                <Popup>
                  <div style={{ fontSize: '14px', color: '#333' }}>
                    <strong>{c.type === 'power' ? 'Свет' : 'Вода'}: {c.status === 'off' ? 'НЕТ' : 'ЕСТЬ'}</strong><br />
                    {isConfirmed ? `✅ Подтверждено (${c.count} чел.)` : `⏳ Ожидает подтверждения`}
                    {c.street && <div style={{ marginTop: '4px', fontWeight: 'bold' }}>📍 {c.street}</div>}
                    {c.comment && <div style={{ marginTop: '8px', padding: '8px', backgroundColor: '#f3f4f6', borderRadius: '4px', fontStyle: 'italic' }}>"{c.comment}"</div>}
                  </div>
                </Popup>
              </Circle>
            );
          })}

          {picked && <Circle center={[picked.lat, picked.lng]} radius={30} pathOptions={{ color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.8 }} />}
        </MapContainer>

        {/* Нижняя панель (Ввод данных) */}
        <div style={{ position: 'absolute', bottom: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 9999, width: '92%', maxWidth: '400px' }}>
          {!picked ? (
            <div style={{ backgroundColor: bgColor, color: textColor, textAlign: 'center', padding: '12px', borderRadius: '12px', fontSize: '14px', boxShadow: panelShadow }}>
              Ткните на карту или нажмите 🎯
            </div>
          ) : (
            <div style={{ backgroundColor: bgColor, borderRadius: '12px', padding: '12px', boxShadow: panelShadow }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', padding: '0 4px' }}>
                <span style={{ fontSize: '12px', color: textColor, fontWeight: 'bold' }}>Что у вас с ресурсами?</span>
                <button onClick={() => { setPicked(null); setComment(''); }} style={{ background: 'none', border: 'none', color: '#ef4444', fontWeight: 'bold', cursor: 'pointer' }}>Отмена ✕</button>
              </div>
              <input type="text" placeholder="Комментарий (во сколько выключили?)" value={comment} onChange={(e) => setComment(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '8px', border: `1px solid ${borderColor}`, backgroundColor: 'transparent', color: textColor, marginBottom: '8px', fontSize: '14px', boxSizing: 'border-box' }} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button disabled={sending} onClick={() => sendReport('power', 'off')} style={{ backgroundColor: '#ef4444', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Света нет</button>
                <button disabled={sending} onClick={() => sendReport('power', 'on')} style={{ backgroundColor: '#22c55e', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Свет есть</button>
                <button disabled={sending} onClick={() => sendReport('water', 'off')} style={{ backgroundColor: '#3b82f6', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Воды нет</button>
                <button disabled={sending} onClick={() => sendReport('water', 'on')} style={{ backgroundColor: '#14b8a6', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Вода есть</button>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}