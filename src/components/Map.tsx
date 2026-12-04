'use client';

import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Circle, Popup, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase, ensureAnonUser } from '@/lib/supabase';

type Report = { id: string; type: 'power' | 'water'; status: 'off' | 'on'; lat: number; lng: number; created_at: string; comment: string | null; };
type Cluster = { lat: number; lng: number; count: number; type: 'power' | 'water'; status: 'off' | 'on'; latestTime: string; comment: string | null; };

const CITIES = {
  simferopol: { name: 'Симферополь', center: [44.9521, 34.1024] as [number, number] },
  krasnodar: { name: 'Краснодар', center: [45.0355, 38.9753] as [number, number] },
};

const DEFAULT_ZOOM = 14;
const CLUSTER_RADIUS_METERS = 500;
const ZONE_RADIUS_METERS = 200;

// Ссылки на карты для двух тем
const TILES = {
  light: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
  dark: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
};

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click(e) { onPick(e.latlng.lat, e.latlng.lng); } });
  return null;
}

function MapController({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => { map.flyTo(center, map.getZoom(), { animate: true }); }, [center, map]);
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

export default function Map() {
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [recentReports, setRecentReports] = useState<Report[]>([]); // Для журнала
  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(null);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);

  // Состояния для интерфейса
  const [theme, setTheme] = useState<'light' | 'dark'>('dark'); // По умолчанию темная
  const [showJournal, setShowJournal] = useState(false);
  const [currentCity, setCurrentCity] = useState<keyof typeof CITIES>('simferopol');
  const [mapCenter, setMapCenter] = useState<[number, number]>(CITIES.simferopol.center);

  // Динамические стили в зависимости от темы
  const isDark = theme === 'dark';
  const bgColor = isDark ? 'rgba(30, 30, 30, 0.95)' : 'rgba(255, 255, 255, 0.95)';
  const textColor = isDark ? '#ffffff' : '#333333';
  const panelShadow = isDark ? '0 4px 12px rgba(0,0,0,0.5)' : '0 4px 12px rgba(0,0,0,0.1)';
  const borderColor = isDark ? '#444' : '#ddd';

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
    setRecentReports(rawReports); // Сохраняем для журнала

    const newClusters: Cluster[] = [];
    rawReports.forEach(report => {
      const existingCluster = newClusters.find(c => c.type === report.type && c.status === report.status && getDistanceFromLatLonInM(c.lat, c.lng, report.lat, report.lng) < CLUSTER_RADIUS_METERS);
      if (existingCluster) {
        existingCluster.count += 1;
        if (report.comment) existingCluster.comment = report.comment;
      } else {
        newClusters.push({ lat: report.lat, lng: report.lng, count: 1, type: report.type, status: report.status, latestTime: report.created_at, comment: report.comment });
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
      await supabase.from('reports').insert({
        user_id: user.id, type, status, lat: picked.lat, lng: picked.lng, comment: comment.trim() || null
      });
      localStorage.setItem('last_report_time', Date.now().toString());
      setPicked(null);
      setComment('');
      await loadReports();
    } catch (e) {
      console.error(e); alert('Не удалось отправить.');
    } finally { setSending(false); }
  }

  function findMe() {
    if (!navigator.geolocation) return alert("Нет геолокации");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: [number, number] = [position.coords.latitude, position.coords.longitude];
        setMapCenter(coords); setPicked({ lat: coords[0], lng: coords[1] });
      },
      () => alert("Не удалось определить местоположение.")
    );
  }

  if (loading) return <div style={{ display: 'flex', height: '100vh', justifyContent: 'center', alignItems: 'center', backgroundColor: isDark ? '#121212' : '#fff', color: textColor }}>Загружаем...</div>;

  return (
    <div style={{ position: 'relative', height: '100vh', width: '100vw', overflow: 'hidden', backgroundColor: isDark ? '#121212' : '#f0f0f0' }}>

      {/* Верхняя панель (Город) */}
      <div style={{ position: 'absolute', top: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 1000, backgroundColor: bgColor, padding: '8px 16px', borderRadius: '20px', boxShadow: panelShadow }}>
        <select style={{ border: 'none', background: 'transparent', fontWeight: 'bold', outline: 'none', cursor: 'pointer', color: textColor }} value={currentCity} onChange={(e) => {
          const city = e.target.value as keyof typeof CITIES;
          setCurrentCity(city); setMapCenter(CITIES[city].center);
        }}>
          <option value="simferopol">Симферополь</option>
          <option value="krasnodar">Краснодар</option>
        </select>
      </div>

      {/* Боковая панель инструментов (Справа) */}
      <div style={{ position: 'absolute', right: '16px', top: '100px', zIndex: 1000, display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <button onClick={() => setTheme(isDark ? 'light' : 'dark')} style={{ backgroundColor: bgColor, color: textColor, padding: '12px', borderRadius: '50%', boxShadow: panelShadow, border: 'none', cursor: 'pointer', fontSize: '20px' }} title="Сменить тему">
          {isDark ? '☀️' : '🌙'}
        </button>
        <button onClick={() => setShowJournal(true)} style={{ backgroundColor: bgColor, color: textColor, padding: '12px', borderRadius: '50%', boxShadow: panelShadow, border: 'none', cursor: 'pointer', fontSize: '20px' }} title="Журнал событий">
          📖
        </button>
        <button onClick={findMe} style={{ backgroundColor: bgColor, color: textColor, padding: '12px', borderRadius: '50%', boxShadow: panelShadow, border: 'none', cursor: 'pointer', fontSize: '20px' }} title="Моё местоположение">
          🎯
        </button>
      </div>

      <MapContainer center={mapCenter} zoom={DEFAULT_ZOOM} style={{ height: '100%', width: '100%' }}>
        {/* Меняем карту в зависимости от темы */}
        <TileLayer
          attribution='🇷🇺 &copy; OpenStreetMap'
          url={isDark ? TILES.dark : TILES.light}
        />
        <MapController center={mapCenter} />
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

      {/* 📖 Журнал событий (Всплывающее окно снизу) */}
      {showJournal && (
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '60vh', backgroundColor: bgColor, zIndex: 10000, borderTopLeftRadius: '20px', borderTopRightRadius: '20px', boxShadow: '0 -4px 12px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', borderBottom: `1px solid ${borderColor}` }}>
            <h3 style={{ margin: 0, color: textColor }}>📖 Журнал событий</h3>
            <button onClick={() => setShowJournal(false)} style={{ background: 'none', border: 'none', color: textColor, fontSize: '20px', cursor: 'pointer' }}>✕</button>
          </div>

          <div style={{ padding: '16px', overflowY: 'auto', flex: 1 }}>
            {recentReports.length === 0 ? (
              <p style={{ color: textColor, textAlign: 'center', opacity: 0.6 }}>Пока нет событий</p>
            ) : (
              recentReports.map((r, i) => (
                <div key={i} style={{ padding: '12px', borderBottom: `1px solid ${borderColor}`, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: textColor, fontWeight: 'bold' }}>
                    <span>{r.type === 'power' ? '⚡ Свет' : '💧 Вода'}: {r.status === 'off' ? 'Пропал(а)' : 'Появился(ась)'}</span>
                    <span style={{ fontSize: '12px', opacity: 0.7 }}>{new Date(r.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  {r.comment && <span style={{ color: textColor, fontSize: '14px', fontStyle: 'italic', opacity: 0.8 }}>"{r.comment}"</span>}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}