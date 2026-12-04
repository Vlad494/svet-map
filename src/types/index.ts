export type Report = {
  id: string;
  type: 'power' | 'water';
  status: 'off' | 'on';
  lat: number;
  lng: number;
  created_at: string;
  comment: string | null;
  street: string | null;
};

export type Cluster = {
  lat: number;
  lng: number;
  count: number;
  type: 'power' | 'water';
  status: 'off' | 'on';
  latestTime: string;
  comment: string | null;
  street: string | null;
};

export type CityKey = 'simferopol' | 'krasnodar';