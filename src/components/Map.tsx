'use client';

import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css'; // <-- Возвращаем импорт сюда
import { supabase, ensureAnonUser } from '@/lib/supabase';

type Report = { id: string; type: 'power' | 'water'; status: 'off' | 'on'; lat: number; lng: number; created_at: string; };
type Cluster = { lat: number; lng: number; count: number; type: 'power' | 'water'; status: 'off' | 'on'; latestTime: string; };

const CITIES = {
  simferopol: { name: 'Симферополь', center: [44.9521, 34.1024] as [number, number] },
  krasnodar: { name: 'Краснодар', center: [45.0355, 38.9753] as [number, number] },
};

const DEFAULT_ZOOM = 14;
const CLUSTER_RADIUS_METERS = 500;

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click(e) { onPick(e.latlng.lat, e.latlng.lng); } });
  return null;
}

function MapController({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(center, map.getZoom(), { animate: true });
  }, [center, map]);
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
  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currentCity, setCurrentCity] = useState<keyof typeof CITIES>('simferopol');
  const [mapCenter, setMapCenter] = useState<[number, number]>(CITIES.simferopol.center);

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
    const newClusters: Cluster[] = [];

    rawReports.forEach(report => {
      const existingCluster = newClusters.find(c => c.type === report.type && c.status === report.status && getDistanceFromLatLonInM(c.lat, c.lng, report.lat, report.lng) < CLUSTER_RADIUS_METERS);
      if (existingCluster) {
        existingCluster.count += 1;
        if (new Date(report.created_at) > new Date(existingCluster.latestTime)) {
          existingCluster.status = report.status;
          existingCluster.latestTime = report.created_at;
        }
      } else {
        newClusters.push({ lat: report.lat, lng: report.lng, count: 1, type: report.type, status: report.status, latestTime: report.created_at });
      }
    });
    setClusters(newClusters);
  }

  async function sendReport(type: 'power' | 'water', status: 'off' | 'on') {
    if (!picked) return;
    setSending(true);
    try {
      const user = await ensureAnonUser();
      await supabase.from('reports').insert({ user_id: user.id, type, status, lat: picked.lat, lng: picked.lng });
      setPicked(null);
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
        setMapCenter(coords);
        setPicked({ lat: coords[0], lng: coords[1] });
      },
      () => alert("Не удалось определить местоположение.")
    );
  }

  if (loading) return <div style={{ display: 'flex', height: '100vh', justifyContent: 'center', alignItems: 'center' }}>Загружаем...</div>;

  return (
    // Жестко задаем размеры главного контейнера через style
    <div style={{ position: 'relative', height: '100vh', width: '100vw', overflow: 'hidden' }}>

      {/* Верхняя панель с выбором города */}
      <div style={{ position: 'absolute', top: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 1000, backgroundColor: 'white', padding: '8px 16px', borderRadius: '20px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
        <select
          style={{ border: 'none', background: 'transparent', fontWeight: 'bold', outline: 'none', cursor: 'pointer', color: '#333' }}
          value={currentCity}
          onChange={(e) => {
            const city = e.target.value as keyof typeof CITIES;
            setCurrentCity(city);
            setMapCenter(CITIES[city].center);
          }}
        >
          <option value="simferopol">Симферополь</option>
          <option value="krasnodar">Краснодар</option>
        </select>
      </div>

      <MapContainer center={mapCenter} zoom={DEFAULT_ZOOM} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='🇷🇺 &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapController center={mapCenter} />
        <ClickHandler onPick={(lat, lng) => setPicked({ lat, lng })} />

        {clusters.map((c, index) => {
          const isConfirmed = c.count >= 2;
          const color = c.status === 'off' ? '#dc2626' : '#16a34a';
          return (
            <CircleMarker key={index} center={[c.lat, c.lng]} radius={isConfirmed ? 18 : 8}
              pathOptions={{ color: isConfirmed ? color : '#9ca3af', fillColor: isConfirmed ? color : '#9ca3af', fillOpacity: isConfirmed ? 0.8 : 0.4, weight: isConfirmed ? 2 : 1 }}>
              <Popup>
                <strong>{c.type === 'power' ? 'Свет' : 'Вода'}: {c.status === 'off' ? 'НЕТ' : 'ЕСТЬ'}</strong><br />
                {isConfirmed ? `✅ Подтверждено (${c.count} чел.)` : `⏳ Ожидает подтверждения`}
              </Popup>
            </CircleMarker>
          );
        })}

        {picked && (
          <CircleMarker center={[picked.lat, picked.lng]} radius={12} pathOptions={{ color: '#2563eb', fillColor: '#3b82f6', fillOpacity: 0.8 }} />
        )}
      </MapContainer>

      {/* Кнопка Геолокации */}
      <button
        onClick={findMe}
        style={{ position: 'absolute', right: '16px', bottom: '128px', zIndex: 1000, backgroundColor: 'white', padding: '16px', borderRadius: '50%', boxShadow: '0 4px 6px rgba(0,0,0,0.1)', border: 'none', cursor: 'pointer', fontSize: '24px' }}
      >
        🎯
      </button>

      {/* Нижняя панель */}
      <div style={{ position: 'absolute', bottom: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 9999, width: '92%', maxWidth: '400px' }}>
        {!picked ? (
          <div style={{ backgroundColor: 'rgba(0,0,0,0.8)', color: 'white', textAlign: 'center', padding: '12px', borderRadius: '12px', fontSize: '14px' }}>
            Ткните на карту или нажмите 🎯, чтобы найти себя
          </div>
        ) : (
          <div style={{ backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: '12px', padding: '12px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', padding: '0 4px' }}>
              <span style={{ fontSize: '12px', color: '#666', fontWeight: 'bold' }}>Что у вас с ресурсами?</span>
              <button onClick={() => setPicked(null)} style={{ background: 'none', border: 'none', color: '#ef4444', fontWeight: 'bold', cursor: 'pointer' }}>Отмена ✕</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button disabled={sending} onClick={() => sendReport('power', 'off')} style={{ backgroundColor: '#dc2626', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Света нет</button>
              <button disabled={sending} onClick={() => sendReport('power', 'on')} style={{ backgroundColor: '#16a34a', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Свет есть</button>
              <button disabled={sending} onClick={() => sendReport('water', 'off')} style={{ backgroundColor: '#2563eb', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Воды нет</button>
              <button disabled={sending} onClick={() => sendReport('water', 'on')} style={{ backgroundColor: '#0d9488', color: 'white', padding: '12px', borderRadius: '8px', fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>Вода есть</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}