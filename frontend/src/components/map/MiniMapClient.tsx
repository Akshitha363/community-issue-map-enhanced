'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export default function MiniMapClient({
  latitude,
  longitude,
  radiusMeters = 250,
  label
}: {
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  label?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [latitude, longitude],
      zoom: radiusMeters > 350 ? 14 : 15,
      scrollWheelZoom: false
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    const circle = L.circle([latitude, longitude], {
      radius: radiusMeters,
      color: '#0f4c5c',
      fillColor: '#1e8a7e',
      fillOpacity: 0.2,
      weight: 2
    }).addTo(map);

    if (label) {
      circle.bindPopup(`<strong>${label}</strong><br/>Approximate zone (&plusmn;${radiusMeters}m)`);
    }

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [latitude, longitude, radiusMeters, label]);

  return (
    <div
      ref={containerRef}
      className="h-64 w-full rounded-xl border border-slate-200 bg-slate-100"
      aria-label="Approximate issue area map"
    />
  );
}
