'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import { CATEGORY_META, MAP_DEFAULT_LAT, MAP_DEFAULT_LNG, MAP_DEFAULT_ZOOM } from '@/lib/constants';
import { assetUrl } from '@/lib/format';
import { IssueDTO } from '@/types';

export interface HotspotOverlayItem {
  clusterId: number;
  centroid: { lat: number; lng: number };
  radiusMeters: number;
  issueCount: number;
  weightedReportCount: number;
  unresolvedCount: number;
  highUrgencyCount: number;
  dominantCategory: string;
  areaLabel: string;
  severity: 'Emerging' | 'Elevated' | 'High';
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createCategoryIcon(category: IssueDTO['category'], urgency: IssueDTO['urgency']) {
  const meta = CATEGORY_META[category] || CATEGORY_META.Other;
  const ring = urgency === 'Critical' ? '#dc2626' : urgency === 'High' ? '#ea580c' : '#ffffff';
  return L.divIcon({
    className: 'cim-pin-wrapper',
    html: `<div class="cim-pin" style="background:${meta.color};border-color:${ring}"><span>${escapeHtml(meta.short)}</span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -32]
  });
}

const URGENCY_WEIGHT: Record<IssueDTO['urgency'], number> = {
  Critical: 1.0,
  High: 0.78,
  Medium: 0.55,
  Low: 0.35
};

export default function IssueMapClient({
  issues,
  mode = 'markers',
  hotspots = [],
  showHotspots = false,
  selectedIssueId,
  userLocation,
  onSelectIssue
}: {
  issues: IssueDTO[];
  mode?: 'markers' | 'heatmap';
  hotspots?: HotspotOverlayItem[];
  showHotspots?: boolean;
  selectedIssueId?: string | null;
  userLocation?: [number, number] | null;
  onSelectIssue?: (issueId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterGroupRef = useRef<L.MarkerClusterGroup | null>(null);
  const heatLayerRef = useRef<L.LayerGroup | null>(null);
  const hotspotLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [MAP_DEFAULT_LAT, MAP_DEFAULT_LNG],
      zoom: MAP_DEFAULT_ZOOM,
      scrollWheelZoom: true
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    }).addTo(map);

    const clusterGroup = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 48
    });
    const heatLayer = L.layerGroup();
    const hotspotLayer = L.layerGroup();

    map.addLayer(clusterGroup);
    map.addLayer(heatLayer);
    map.addLayer(hotspotLayer);

    mapRef.current = map;
    clusterGroupRef.current = clusterGroup;
    heatLayerRef.current = heatLayer;
    hotspotLayerRef.current = hotspotLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      clusterGroupRef.current = null;
      heatLayerRef.current = null;
      hotspotLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const cluster = clusterGroupRef.current;
    const heat = heatLayerRef.current;
    if (!map || !cluster || !heat) return;

    cluster.clearLayers();
    heat.clearLayers();

    const bounds: [number, number][] = [];
    const seenIds = new Set<string>();

    for (const issue of issues) {
      if (seenIds.has(issue.id)) continue;
      seenIds.add(issue.id);

      const coords = issue.location?.coordinates;
      if (!coords || coords.length !== 2) continue;
      const [lng, lat] = coords;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      bounds.push([lat, lng]);

      if (mode === 'heatmap') {
        const weight = URGENCY_WEIGHT[issue.urgency] + Math.min(0.4, (issue.duplicateCount || 0) * 0.15);
        const color = weight >= 0.9 ? '#dc2626' : weight >= 0.65 ? '#f97316' : '#0f766e';
        const outerRadius = 260 + weight * 260;

        L.circle([lat, lng], {
          radius: outerRadius,
          stroke: false,
          fillColor: color,
          fillOpacity: 0.18
        }).addTo(heat);

        L.circle([lat, lng], {
          radius: outerRadius * 0.45,
          stroke: false,
          fillColor: color,
          fillOpacity: 0.34
        })
          .bindTooltip(`${issue.issueCode} · ${issue.category} (${issue.urgency})`)
          .addTo(heat);
      } else {
        const marker = L.marker([lat, lng], {
          icon: createCategoryIcon(issue.category, issue.urgency),
          title: issue.title
        });

        const shortDesc =
          issue.description.length > 110
            ? `${issue.description.slice(0, 110)}...`
            : issue.description;

        const imgUrl = assetUrl(issue.photoUrl);
        const imgTag = imgUrl
          ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(issue.title)}" style="width:100%;height:110px;object-fit:cover;border-radius:8px;margin-bottom:8px;border:1px solid #e2e8f0" />`
          : '';

        const popupHtml = `
          <div style="min-width:225px;max-width:275px;font-family:Inter,system-ui,sans-serif">
            ${imgTag}
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px">
              <span style="font-size:11px;font-weight:700;color:#0f4c5c">${escapeHtml(issue.issueCode)}</span>
              <span style="font-size:10px;font-weight:600;padding:2px 8px;border-radius:999px;background:#f1f5f9;color:#0f172a">${escapeHtml(issue.status)}</span>
            </div>
            <div style="font-size:14px;font-weight:700;color:#0f172a;line-height:1.3;margin-bottom:4px">${escapeHtml(issue.title)}</div>
            <div style="font-size:11px;color:#475569;margin-bottom:6px">${escapeHtml(issue.category)} &middot; ${escapeHtml(issue.urgency)} &middot; ${escapeHtml(issue.areaLabel)}</div>
            <p style="font-size:12px;color:#334155;line-height:1.4;margin:0 0 8px 0">${escapeHtml(shortDesc)}</p>
            <div style="font-size:10px;color:#64748b;margin-bottom:8px">Approximate zone (&plusmn;${issue.approximateRadiusMeters}m)</div>
            <a href="/issues/${encodeURIComponent(issue.id)}" style="display:inline-block;padding:6px 12px;border-radius:6px;background:#0f4c5c;color:#fff;font-size:12px;font-weight:600;text-decoration:none">View full details &rarr;</a>
          </div>
        `;

        marker.bindPopup(popupHtml);
        marker.on('click', () => {
          if (onSelectIssue) onSelectIssue(issue.id);
        });

        cluster.addLayer(marker);

        if (selectedIssueId && issue.id === selectedIssueId) {
          map.setView([lat, lng], Math.max(map.getZoom(), 15), { animate: true });
        }
      }
    }

    if (!selectedIssueId && bounds.length > 0) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    }
  }, [issues, mode, selectedIssueId, onSelectIssue]);

  useEffect(() => {
    const hotspotLayer = hotspotLayerRef.current;
    if (!hotspotLayer) return;
    hotspotLayer.clearLayers();
    if (!showHotspots || hotspots.length === 0) return;

    for (const hs of hotspots) {
      const color =
        hs.severity === 'High' ? '#dc2626' : hs.severity === 'Elevated' ? '#ea580c' : '#0f766e';
      L.circle([hs.centroid.lat, hs.centroid.lng], {
        radius: hs.radiusMeters,
        color,
        weight: 2,
        dashArray: '6 5',
        fillColor: color,
        fillOpacity: 0.12
      })
        .bindTooltip(
          `<strong>${escapeHtml(hs.severity)} Hotspot</strong> · ${escapeHtml(hs.areaLabel)}<br/>${hs.issueCount} issues (${hs.weightedReportCount} weighted) · Dominant: ${escapeHtml(hs.dominantCategory)}`,
          { sticky: true }
        )
        .addTo(hotspotLayer);
    }
  }, [hotspots, showHotspots]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    if (userLocation) {
      userMarkerRef.current = L.circleMarker(userLocation, {
        radius: 8,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#2563eb',
        fillOpacity: 1
      })
        .bindPopup('Your approximate location')
        .addTo(map);
      map.setView(userLocation, 14, { animate: true });
    }
  }, [userLocation]);

  return (
    <div
      ref={containerRef}
      className="h-[520px] w-full rounded-xl border border-slate-200 bg-slate-100 md:h-[600px]"
      aria-label="Interactive community issue map"
    />
  );
}
