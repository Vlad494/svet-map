'use client';

import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase, ensureAnonUser } from '@/lib/supabase';

type Report = { id: string; type: 'power' | 'water'; status: 'off' | 'on'; lat: number; lng: number; created_at: string; };
type Cluster = { lat: number; lng: number; count: number; type: 'power' | 'water'; status: 'off' | 'on'; latestTime: string; };

// Список городов для быстрого переключения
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

// Компонент для управления полетом карты (центрирование)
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
      const existingCluster = newClusters.find(c =>
        c.type === report.type &&
        c.status === report.status && // <-- Вот это добавлено! Теперь "есть" и "нет" не сливаются
        getDistanceFromLatLonInM(c.lat, c.lng, report.lat, report.lng) < CLUSTER_RADIUS_METERS
      );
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

  async function sendReport(type: 'power' | 'water', status: 'off' | 'on', e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation(); // Останавливаем клик, чтобы он не улетал на карту

    if (!picked) return;
    setSending(true);
    try {
      const user = await ensureAnonUser();

      console.log("Пытаемся отправить:", { type, status, lat: picked.lat, lng: picked.lng });

      const { error } = await supabase.from('reports').insert({
        user_id: user.id,
        type,
        status,
        lat: picked.lat,
        lng: picked.lng,
      });

      // ВАЖНО: Проверяем, не вернула ли база ошибку
      if (error) {
        console.error("Ошибка Supabase:", error);
        alert("Ошибка базы данных: " + error.message);
        return;
      }

      setPicked(null);
      await loadReports();
    } catch (err: any) {
      console.error("Критическая ошибка:", err);
      alert('Не удалось отправить: ' + (err.message || 'Неизвестная ошибка'));
    } finally {
      setSending(false);
    }
  }

  // Функция определения местоположения
  function findMe() {
    if (!navigator.geolocation) {
      alert("Ваш браузер не поддерживает геолокацию.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: [number, number] = [position.coords.latitude, position.coords.longitude];
        setMapCenter(coords);
        setPicked({ lat: coords[0], lng: coords[1] }); // Сразу ставим синюю точку
      },
      (error) => {
        alert("Не удалось определить местоположение. Разрешите доступ в браузере.");
      },
      { enableHighAccuracy: true }
    );
  }

  if (loading) return <div className="h-screen w-screen flex items-center justify-center text-gray-500">Загружаем...</div>;

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      {/* Верхняя панель с выбором города */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-white/90 px-4 py-2 rounded-full shadow-md">
        <select
          className="bg-transparent font-semibold outline-none cursor-pointer text-gray-800"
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
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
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

      {/* Кнопка "Моё местоположение" справа */}
      <button
        onClick={findMe}
        className="absolute right-4 bottom-32 z-[1000] bg-white p-4 rounded-full shadow-lg hover:bg-gray-50 flex items-center justify-center"
        title="Моё местоположение"
      >
        <span className="text-2xl">🎯</span>
      </button>

      {/* Нижняя панель управления */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[9999] w-[92%] max-w-md">
        {!picked ? (
          <div className="bg-black/80 text-white text-center py-3 rounded-xl text-sm font-medium">
            Ткните на карту или нажмите 🎯, чтобы найти себя
          </div>
        ) : (
          <div className="bg-white/95 rounded-xl p-3 shadow-lg">
            <div className="flex justify-between items-center mb-2 px-1">
              <span className="text-xs text-gray-500 font-medium">Что у вас с ресурсами?</span>
              <button onClick={() => setPicked(null)} className="text-red-500 text-sm font-bold hover:underline">Отмена ✕</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={sending} onClick={(e) => sendReport('power', 'off', e)} className="bg-red-600 text-white py-3 rounded-lg font-semibold hover:bg-red-700 active:scale-95 transition-transform">Света нет</button>
              <button type="button" disabled={sending} onClick={(e) => sendReport('power', 'on', e)} className="bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 active:scale-95 transition-transform">Свет есть</button>
              <button type="button" disabled={sending} onClick={(e) => sendReport('water', 'off', e)} className="bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 active:scale-95 transition-transform">Воды нет</button>
              <button type="button" disabled={sending} onClick={(e) => sendReport('water', 'on', e)} className="bg-teal-600 text-white py-3 rounded-lg font-semibold hover:bg-teal-700 active:scale-95 transition-transform">Вода есть</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}