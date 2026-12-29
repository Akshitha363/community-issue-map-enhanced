'use client';

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Card } from '@/components/ui/Card';

const STATUS_COLORS: Record<string, string> = {
  Open: '#2563eb',
  Assigned: '#4f46e5',
  'In Progress': '#d97706',
  Resolved: '#059669',
  Pending: '#d97706',
  Approved: '#059669',
  Rejected: '#e11d48',
  Duplicate: '#7c3aed'
};

export function DistributionCharts({
  statusTitle,
  statusData,
  categoryTitle,
  categoryData
}: {
  statusTitle: string;
  statusData: { name: string; value: number }[];
  categoryTitle: string;
  categoryData: { name: string; value: number }[];
}) {
  const nonZeroStatus = statusData.filter((d) => d.value > 0);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="p-5">
        <h3 className="text-sm font-semibold text-slate-900">{statusTitle}</h3>
        <div className="mt-4 h-60 w-full">
          {nonZeroStatus.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              No data available yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={nonZeroStatus}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                  isAnimationActive={false}
                >
                  {nonZeroStatus.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={STATUS_COLORS[entry.name] || '#0f4c5c'}
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          {statusData.map((entry) => (
            <span key={entry.name} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: STATUS_COLORS[entry.name] || '#0f4c5c' }}
              />
              {entry.name}: <strong className="text-slate-900">{entry.value}</strong>
            </span>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="text-sm font-semibold text-slate-900">{categoryTitle}</h3>
        <div className="mt-4 h-64 w-full">
          {categoryData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              No data available yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 8, right: 8, left: -18, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  angle={-20}
                  textAnchor="end"
                  interval={0}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="value" fill="#0f4c5c" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>
    </div>
  );
}
