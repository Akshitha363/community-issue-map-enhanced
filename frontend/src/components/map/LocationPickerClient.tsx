'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { MAP_DEFAULT_LAT, MAP_DEFAULT_LNG, MAP_DEFAULT_ZOOM } from '@/lib/constants';

export default function LocationPickerClient({
  latitude,
  longitude,
  isSensitive,
  onChange
}: {
  latitude: number;
  longitude: number;
  isSensitive: boolean;
  onChange: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [latitude || MAP_DEFAULT_LAT, longitude || MAP_DEFAULT_LNG],
      zoom: MAP_DEFAULT_ZOOM
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      onChange(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (markerRef.current) markerRef.current.remove();
    if (circleRef.current) circleRef.current.remove();

    circleRef.current = L.circle([latitude, longitude], {
      radius: isSensitive ? 450 : 250,
      color: '#0f4c5c',
      fillColor: '#1e8a7e',
      fillOpacity: 0.16,
      weight: 1.5,
      dashArray: '4 4'
    }).addTo(map);

    markerRef.current = L.circleMarker([latitude, longitude], {
      radius: 8,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#0f4c5c',
      fillOpacity: 1
    }).addTo(map);
  }, [latitude, longitude, isSensitive]);

  return (
    <div
      ref={containerRef}
      className="h-72 w-full rounded-xl border border-slate-300 bg-slate-100"
      aria-label="Click map to pick issue location"
    />
  );
}
