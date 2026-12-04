'use client';

import { useEffect } from 'react';
import { MapContainer, TileLayer, Circle, Popup, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Cluster } from '@/types';
import { ZONE_RADIUS_METERS } from '@/lib/mapUtils';

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click(e) { onPick(e.latlng.lat, e.latlng.lng); } });
  return null;
}

function MapController({ center, zoom }: { center: [number, number]; zoom?: number }) {
  const map = useMap();
  useEffect(() => { map.flyTo(center, zoom || map.getZoom(), { animate: true }); }, [center, zoom, map]);
  return null;
}

interface MapViewProps {
  center: [number, number];
  zoom: number;
  clusters: Cluster[];
  picked: { lat: number; lng: number } | null;
  isDark: boolean;
  onPick: (lat: number, lng: number) => void;
}

export default function MapView({ center, zoom, clusters, picked, isDark, onPick }: MapViewProps) {
  return (
    <>
      <style>{`
        .dark-map .leaflet-tile-pane { filter: invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%); }
      `}</style>

      <MapContainer className={isDark ? 'dark-map' : ''} center={center} zoom={zoom} style={{ height: '100%', width: '100%' }} zoomControl={false}>
        <TileLayer attribution='🇷🇺 &copy; OpenStreetMap' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <MapController center={center} zoom={zoom} />
        <ClickHandler onPick={onPick} />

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
    </>
  );
}