'use client';

import dynamic from 'next/dynamic';

// Leaflet работает только в браузере, поэтому грузим его динамически
const Map = dynamic(() => import('@/components/Map'), {
  ssr: false,
  loading: () => (
    <div className="h-screen w-screen flex items-center justify-center text-gray-500">
      Загружаем карту...
    </div>
  ),
});

export default function Home() {
  return <Map />;
}