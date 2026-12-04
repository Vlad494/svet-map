import { CityKey } from '@/types';

export const CITIES: Record<CityKey, { name: string; center: [number, number] }> = {
  simferopol: { name: 'Симферополь', center: [44.9521, 34.1024] },
  krasnodar: { name: 'Краснодар', center: [45.0355, 38.9753] },
};

export const DEFAULT_ZOOM = 14;
export const CLUSTER_RADIUS_METERS = 500;
export const ZONE_RADIUS_METERS = 200;
export const MAX_CITY_RADIUS = 30000; // 30 км

// Расчет расстояния между координатами
export function getDistanceFromLatLonInM(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Получение названия улицы
export async function getStreetName(lat: number, lng: number) {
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