'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Save, Shield } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { apiRequest, ApiClientError } from '@/lib/api';
import { MAP_DEFAULT_LAT, MAP_DEFAULT_LNG, REPORT_CATEGORIES, URGENCY_LEVELS } from '@/lib/constants';
import { ReportCategory, ReportDTO, UrgencyLevel } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ErrorBanner, LoadingSpinner } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/ToastProvider';

const LocationPickerClient = dynamic(() => import('@/components/map/LocationPickerClient'), {
  ssr: false
});

function EditReportForm() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { notify } = useToast();

  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ReportCategory>('Pothole');
  const [urgency, setUrgency] = useState<UrgencyLevel>('Medium');
  const [approximateLocation, setApproximateLocation] = useState('');
  const [latitude, setLatitude] = useState(MAP_DEFAULT_LAT);
  const [longitude, setLongitude] = useState(MAP_DEFAULT_LNG);
  const [isSensitive, setIsSensitive] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    apiRequest<{ report: ReportDTO }>(`/reports/${params.id}`)
      .then((res) => {
        const r = res.data.report;
        if (r.moderationStatus !== 'Pending') {
          setError(`Only pending reports can be edited (current status: ${r.moderationStatus}).`);
          return;
        }
        setTitle(r.title);
        setDescription(r.description);
        setCategory(r.category);
        setUrgency(r.urgency);
        setApproximateLocation(r.approximateLocation);
        setIsSensitive(r.isSensitiveLocation);
        const [lng, lat] = (r.privateLocation || r.publicLocation).coordinates;
        setLatitude(lat);
        setLongitude(lng);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load report.');
      })
      .finally(() => setLoading(false));
  }, [params?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!params?.id) return;
    setError(null);
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('description', description.trim());
      formData.append('category', category);
      formData.append('urgency', urgency);
      formData.append('approximateLocation', approximateLocation.trim());
      formData.append('latitude', String(latitude));
      formData.append('longitude', String(longitude));
      formData.append('isSensitiveLocation', String(isSensitive));
      if (photoFile) formData.append('photo', photoFile);

      await apiRequest(`/reports/${params.id}`, {
        method: 'PATCH',
        body: formData,
        isFormData: true
      });
      notify('Pending report updated.', 'success');
      router.push(`/reports/${params.id}`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update report.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading report..." />;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href={`/reports/${params?.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0f4c5c]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Report
      </Link>
      <h1 className="text-2xl font-bold text-slate-900">Edit Pending Report</h1>

      <Card className="mt-5 p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <ErrorBanner message={error} />}

          <div>
            <label htmlFor="title" className="block text-sm font-medium text-slate-700">
              Title
            </label>
            <input
              id="title"
              type="text"
              required
              minLength={5}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="category" className="block text-sm font-medium text-slate-700">
                Category
              </label>
              <select
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ReportCategory)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
              >
                {REPORT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="urgency" className="block text-sm font-medium text-slate-700">
                Urgency
              </label>
              <select
                id="urgency"
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
              >
                {URGENCY_LEVELS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="description" className="block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="description"
              required
              minLength={15}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="area" className="block text-sm font-medium text-slate-700">
              Approximate Location
            </label>
            <input
              id="area"
              type="text"
              required
              value={approximateLocation}
              onChange={(e) => setApproximateLocation(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
            />
          </div>

          <div>
            <LocationPickerClient
              latitude={latitude}
              longitude={longitude}
              isSensitive={isSensitive}
              onChange={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
            />
            <label className="mt-2.5 flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={isSensitive}
                onChange={(e) => setIsSensitive(e.target.checked)}
              />
              <Shield className="h-3.5 w-3.5 text-[#0f4c5c]" />
              Apply extra privacy masking (±450m)
            </label>
          </div>

          <div>
            <label htmlFor="newPhoto" className="block text-sm font-medium text-slate-700">
              Replace photo (optional)
            </label>
            <input
              id="newPhoto"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
              className="mt-1.5 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#0f4c5c]/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#0f4c5c]"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <Button type="button" variant="secondary" onClick={() => router.back()}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              <Save className="h-4 w-4" />
              Save Changes
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

export default function EditReportPage() {
  return (
    <ProtectedRoute>
      <EditReportForm />
    </ProtectedRoute>
  );
}
