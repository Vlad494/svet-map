'use client';

import { useEffect, useState } from 'react';
import { supabase, ensureAnonUser } from '@/lib/supabase';
import { Report, Cluster } from '@/types';
import { ALL_CITIES, City } from '@/lib/cities'; // Импортируем новые города
import { DEFAULT_ZOOM, CLUSTER_RADIUS_METERS, MAX_CITY_RADIUS, getDistanceFromLatLonInM, getStreetName } from '@/lib/mapUtils';

import Sidebar from './Sidebar';
import TopControls from './TopControls';
import BottomPanel from './BottomPanel';
import MapView from './MapView';

export default function Map() {
  const [allReports, setAllReports] = useState<Report[]>([]);
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [recentReports, setRecentReports] = useState<Report[]>([]);

  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(null);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [onlineCount, setOnlineCount] = useState(1);

  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [isJournalOpen, setIsJournalOpen] = useState(true);

  // Теперь храним объект города, а не просто ключ
  const [currentCity, setCurrentCity] = useState<City>(ALL_CITIES[0]); // По умолчанию Симферополь
  const [mapCenter, setMapCenter] = useState<[number, number]>(ALL_CITIES[0].center);
  const [flyToZoom, setFlyToZoom] = useState<number>(DEFAULT_ZOOM);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'power_off' | 'power_on' | 'water_off' | 'water_on'>('all');

  const isDark = theme === 'dark';
  const bgColor = isDark ? 'rgba(25, 25, 25, 0.95)' : 'rgba(255, 255, 255, 0.95)';
  const textColor = isDark ? '#ffffff' : '#333333';
  const panelShadow = isDark ? '0 4px 12px rgba(0,0,0,0.5)' : '0 4px 12px rgba(0,0,0,0.1)';
  const borderColor = isDark ? '#333' : '#eee';

  useEffect(() => {
    let channel: any;

    (async () => {
      const user = await ensureAnonUser();
      await loadReports();
      setLoading(false);

      // Подключаемся к каналу присутствия Supabase
      channel = supabase.channel('online-users', {
        config: {
          presence: {
            key: user.id, // Используем анонимный ID устройства как ключ
          },
        },
      });

      channel
        .on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState();
          // Считаем количество уникальных ключей (устройств) в канале
          const count = Object.keys(state).length;
          setOnlineCount(count || 1);
        })
        .subscribe(async (status: string) => {
          if (status === 'SUBSCRIBED') {
            // Отправляем сигнал, что мы онлайн
            await channel.track({ online_at: new Date().toISOString() });
          }
        });
    })();

    // Отключаемся при закрытии вкладки
    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    processReports();
  }, [currentCity, allReports]);

  async function loadReports() {
    const since = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase.from('reports').select('*').gte('created_at', since).order('created_at', { ascending: false }).limit(1000);
    if (error) { console.error(error); return; }
    setAllReports(data as Report[]);
  }

  function processReports() {
    const center = currentCity.center;

    // Оставляем точки в радиусе 30 км от выбранного города
    const cityReports = allReports.filter(r => getDistanceFromLatLonInM(center[0], center[1], r.lat, r.lng) < MAX_CITY_RADIUS);
    setRecentReports(cityReports);

    const newClusters: Cluster[] = [];
    cityReports.forEach(report => {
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
      const street = await getStreetName(picked.lat, picked.lng);

      await supabase.from('reports').insert({
        user_id: user.id, type, status, lat: picked.lat, lng: picked.lng, comment: comment.trim() || null, street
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

  const filteredJournal = recentReports.filter(r => {
    const matchSearch = searchQuery === '' || (r.street && r.street.toLowerCase().includes(searchQuery.toLowerCase()));
    let matchFilter = true;
    if (filterType === 'power_off') matchFilter = r.type === 'power' && r.status === 'off';
    if (filterType === 'power_on') matchFilter = r.type === 'power' && r.status === 'on';
    if (filterType === 'water_off') matchFilter = r.type === 'water' && r.status === 'off';
    if (filterType === 'water_on') matchFilter = r.type === 'water' && r.status === 'on';
    return matchSearch && matchFilter;
  });

  if (loading) return <div style={{ display: 'flex', height: '100vh', justifyContent: 'center', alignItems: 'center', backgroundColor: isDark ? '#121212' : '#fff', color: textColor }}>Загружаем...</div>;

  return (
    <div style={{ position: 'relative', height: '100vh', width: '100vw', overflow: 'hidden', backgroundColor: isDark ? '#121212' : '#f0f0f0', display: 'flex' }}>

      <Sidebar
        isOpen={isJournalOpen} onClose={() => setIsJournalOpen(false)}
        isDark={isDark} bgColor={bgColor} textColor={textColor} borderColor={borderColor} panelShadow={panelShadow}
        searchQuery={searchQuery} setSearchQuery={setSearchQuery}
        filterType={filterType} setFilterType={setFilterType}
        filteredJournal={filteredJournal} onReportClick={(lat, lng) => { setMapCenter([lat, lng]); setFlyToZoom(16); }}
      />

      {!isJournalOpen && (
        <button onClick={() => setIsJournalOpen(true)} style={{ position: 'absolute', left: '16px', top: '16px', zIndex: 2000, backgroundColor: bgColor, color: textColor, padding: '12px', borderRadius: '12px', boxShadow: panelShadow, border: 'none', cursor: 'pointer', fontSize: '18px' }}>
          📖 Открыть журнал
        </button>
      )}

      <div style={{ flex: 1, position: 'relative' }}>
        <TopControls
          isDark={isDark} bgColor={bgColor} textColor={textColor} panelShadow={panelShadow} borderColor={borderColor}
          currentCity={currentCity}
          onlineCount={onlineCount} // <-- ДОБАВИТЬ СЮДА
          onLocationSelect={(lat, lng, zoom, isCity, cityObj) => {
            setMapCenter([lat, lng]);
            setFlyToZoom(zoom);
            if (isCity && cityObj) setCurrentCity(cityObj);
          }}
          onThemeToggle={() => setTheme(isDark ? 'light' : 'dark')}
          onFindMe={findMe}
        />

        <MapView center={mapCenter} zoom={flyToZoom} clusters={clusters} picked={picked} isDark={isDark} onPick={(lat, lng) => setPicked({ lat, lng })} />

        <BottomPanel
          picked={picked} onCancel={() => { setPicked(null); setComment(''); }}
          comment={comment} setComment={setComment} onSend={sendReport} sending={sending}
          bgColor={bgColor} textColor={textColor} borderColor={borderColor} panelShadow={panelShadow}
        />
      </div>
    </div>
  );
}