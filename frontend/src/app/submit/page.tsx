'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  LocateFixed,
  MapPin,
  Save,
  Send,
  Shield,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { apiRequest, ApiClientError } from '@/lib/api';
import {
  CATEGORY_SUBCATEGORIES,
  MAP_DEFAULT_LAT,
  MAP_DEFAULT_LNG,
  REPORT_CATEGORIES,
  URGENCY_LEVELS
} from '@/lib/constants';
import { ReportCategory, ReportDTO, UrgencyLevel } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/ToastProvider';

const DRAFT_STORAGE_KEY = 'cim_report_draft_v1';

const LocationPickerClient = dynamic(() => import('@/components/map/LocationPickerClient'), {
  ssr: false,
  loading: () => (
    <div className="flex h-72 items-center justify-center rounded-xl border border-slate-300 bg-slate-100 text-xs text-slate-500">
      Loading location picker map...
    </div>
  )
});

function SubmitReportWizard() {
  const router = useRouter();
  const { notify } = useToast();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ReportCategory>('Pothole');
  const [subcategory, setSubcategory] = useState('');
  const [urgency, setUrgency] = useState<UrgencyLevel>('Medium');
  const [approximateLocation, setApproximateLocation] = useState('');
  const [latitude, setLatitude] = useState(MAP_DEFAULT_LAT);
  const [longitude, setLongitude] = useState(MAP_DEFAULT_LNG);
  const [isSensitive, setIsSensitive] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [hasDraftNotice, setHasDraftNotice] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReportDTO | null>(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiHint, setAiHint] = useState<{
    category: { suggestedCategory: ReportCategory; confidence: number; disclaimer: string };
    priority: { suggestedUrgency: UrgencyLevel; reasons: string[] };
  } | null>(null);
  const [similarMatches, setSimilarMatches] = useState<
    { issueId: string; issueCode: string; title: string; distanceMeters: number }[]
  >([]);

  // Load saved draft if present
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.title || parsed.description) {
          setTitle(parsed.title || '');
          setDescription(parsed.description || '');
          if (parsed.category) setCategory(parsed.category);
          if (parsed.subcategory) setSubcategory(parsed.subcategory);
          if (parsed.urgency) setUrgency(parsed.urgency);
          if (parsed.approximateLocation) setApproximateLocation(parsed.approximateLocation);
          if (typeof parsed.latitude === 'number') setLatitude(parsed.latitude);
          if (typeof parsed.longitude === 'number') setLongitude(parsed.longitude);
          if (typeof parsed.isSensitive === 'boolean') setIsSensitive(parsed.isSensitive);
          setHasDraftNotice(true);
        }
      }
    } catch {
      // ignore corrupted draft
    }
  }, []);

  const saveDraft = () => {
    try {
      window.localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          title,
          description,
          category,
          subcategory,
          urgency,
          approximateLocation,
          latitude,
          longitude,
          isSensitive
        })
      );
      notify('Draft saved locally on this device.', 'success');
    } catch {
      notify('Unable to save draft locally.', 'error');
    }
  };

  const discardDraft = () => {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    setHasDraftNotice(false);
    setTitle('');
    setDescription('');
    setSubcategory('');
    setApproximateLocation('');
    setAiHint(null);
    setSimilarMatches([]);
    notify('Saved draft cleared.', 'info');
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        notify('Updated pin to your current location.', 'success');
      },
      () => setError('Location permission denied or unavailable.')
    );
  };

  const runSmartAssist = async () => {
    if (title.trim().length < 4) {
      setError('Enter a short issue title first to analyze.');
      return;
    }
    setError(null);
    setAiLoading(true);
    try {
      const [sugRes, dupRes] = await Promise.all([
        apiRequest<{
          category: { suggestedCategory: ReportCategory; confidence: number; disclaimer: string };
          priority: { suggestedUrgency: UrgencyLevel; reasons: string[] };
        }>('/intelligence/suggest', {
          method: 'POST',
          body: { title: title.trim(), description: description.trim() }
        }),
        apiRequest<{ issueId: string; issueCode: string; title: string; distanceMeters: number }[]>(
          '/intelligence/check-duplicates',
          {
            method: 'POST',
            body: { title: title.trim(), description: description.trim(), category, latitude, longitude }
          }
        )
      ]);
      setAiHint(sugRes.data);
      setSimilarMatches(dupRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch suggestions right now.');
    } finally {
      setAiLoading(false);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Only JPEG, PNG, and WebP images are supported.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Photo must be 5 MB or smaller.');
      return;
    }
    setError(null);
    setPhotoFile(file);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const clearPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview(null);
    setPhotoFile(null);
  };

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (title.trim().length < 5) {
        setError('Title must be at least 5 characters.');
        return;
      }
      if (description.trim().length < 15) {
        setError('Description must be at least 15 characters.');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (approximateLocation.trim().length < 3) {
        setError('Please enter an approximate location or nearby landmark.');
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (step !== 3 || submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('description', description.trim());
      formData.append('category', category);
      if (subcategory) formData.append('subcategory', subcategory);
      formData.append('urgency', urgency);
      formData.append('approximateLocation', approximateLocation.trim());
      formData.append('latitude', String(latitude));
      formData.append('longitude', String(longitude));
      formData.append('isSensitiveLocation', String(isSensitive));
      if (photoFile) formData.append('photo', photoFile);

      const res = await apiRequest<ReportDTO>('/reports', {
        method: 'POST',
        body: formData,
        isFormData: true
      });

      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      setReceipt(res.data);
      notify('Report submitted and queued for moderator review.', 'success');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to submit report. Your inputs are preserved so you can retry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Submission Receipt view
  if (receipt) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Report Submitted Successfully</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your report is now queued for moderator review. Save your unique tracking ID below.
          </p>
          <div className="mx-auto mt-5 max-w-sm rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Tracking Reference ID
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-[#0f4c5c]">
              {receipt.reportCode || receipt.id}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Status: <strong>{receipt.moderationStatus}</strong> · {receipt.category}
              {receipt.subcategory ? ` (${receipt.subcategory})` : ''}
            </p>
          </div>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href={`/reports/${receipt.id}`}
              className="rounded-lg bg-[#0f4c5c] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a3540]"
            >
              Track This Report
            </Link>
            <Link
              href="/my-reports"
              className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Go to My Reports
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Submit a Community Issue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Complete the 3-step wizard. Moderators verify submissions before public display.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={saveDraft}>
            <Save className="h-3.5 w-3.5" />
            Save Draft
          </Button>
          {hasDraftNotice && (
            <Button type="button" variant="ghost" size="sm" onClick={discardDraft}>
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Stepper */}
      <ol className="mt-6 grid grid-cols-3 gap-2 text-xs font-semibold">
        {[
          { num: 1, label: '1. Issue Details' },
          { num: 2, label: '2. Location & Privacy' },
          { num: 3, label: '3. Photo & Review' }
        ].map((s) => (
          <li
            key={s.num}
            className={`rounded-lg border px-3 py-2 text-center transition ${
              step === s.num
                ? 'border-[#0f4c5c] bg-[#0f4c5c] text-white'
                : step > s.num
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            {s.label}
          </li>
        ))}
      </ol>

      {hasDraftNotice && (
        <p className="mt-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
          Restored your locally saved draft. You can continue editing or click Clear to start fresh.
        </p>
      )}

      <Card className="mt-5 p-6 sm:p-8">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <ErrorBanner message={error} />}

          {step === 1 && (
            <>
              <div>
                <label htmlFor="title" className="block text-sm font-medium text-slate-700">
                  Issue title <span className="text-rose-500">*</span>
                </label>
                <input
                  id="title"
                  type="text"
                  required
                  minLength={5}
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Deep pothole near Elm & 4th crosswalk"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="category" className="block text-sm font-medium text-slate-700">
                    Category
                  </label>
                  <select
                    id="category"
                    value={category}
                    onChange={(e) => {
                      const next = e.target.value as ReportCategory;
                      setCategory(next);
                      setSubcategory('');
                    }}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {REPORT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="subcategory" className="block text-sm font-medium text-slate-700">
                    Subcategory
                  </label>
                  <select
                    id="subcategory"
                    value={subcategory}
                    onChange={(e) => setSubcategory(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">General / Select...</option>
                    {(CATEGORY_SUBCATEGORIES[category] || []).map((sc) => (
                      <option key={sc} value={sc}>
                        {sc}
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
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
                  Detailed description <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="description"
                  required
                  minLength={15}
                  maxLength={2500}
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe size, safety impact, and duration..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
                />
              </div>

              {/* Smart NLP Assist */}
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f4c5c]">
                    <Sparkles className="h-4 w-4 text-[#1e8a7e]" />
                    Smart Category, Priority &amp; Nearby Duplicate Check
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={aiLoading}
                    onClick={runSmartAssist}
                  >
                    Analyze Draft
                  </Button>
                </div>
                {aiHint && (
                  <div className="mt-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between rounded-lg border border-teal-200 bg-white p-2.5">
                      <span>
                        Suggested category: <strong>{aiHint.category.suggestedCategory}</strong> (
                        {aiHint.category.confidence}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCategory(aiHint.category.suggestedCategory);
                          setSubcategory('');
                        }}
                        className="font-semibold text-[#0f4c5c] hover:underline cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-teal-200 bg-white p-2.5">
                      <div>
                        <span>
                          Suggested priority: <strong>{aiHint.priority.suggestedUrgency}</strong>
                        </span>
                        <p className="text-[11px] text-slate-500">
                          {aiHint.priority.reasons.join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUrgency(aiHint.priority.suggestedUrgency)}
                        className="font-semibold text-[#0f4c5c] hover:underline cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                )}
                {similarMatches.length > 0 && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-amber-900">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Possible matching issues nearby
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {similarMatches.map((m) => (
                        <li key={m.issueId} className="flex justify-between rounded bg-white px-2 py-1">
                          <span>
                            <strong>{m.issueCode}</strong>: {m.title} ({m.distanceMeters}m)
                          </span>
                          <a
                            href={`/issues/${m.issueId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-[#0f4c5c] hover:underline"
                          >
                            View &rarr;
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <label
                  htmlFor="approximateLocation"
                  className="block text-sm font-medium text-slate-700"
                >
                  Approximate location / landmark <span className="text-rose-500">*</span>
                </label>
                <input
                  id="approximateLocation"
                  type="text"
                  required
                  minLength={3}
                  maxLength={200}
                  value={approximateLocation}
                  onChange={(e) => setApproximateLocation(e.target.value)}
                  placeholder="e.g., Elm Avenue & 4th Street, North Quarter"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                    <MapPin className="h-4 w-4 text-[#0f4c5c]" />
                    Click map to place pin
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-500">
                      {latitude.toFixed(5)}, {longitude.toFixed(5)}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleUseCurrentLocation}
                    >
                      <LocateFixed className="h-3.5 w-3.5" />
                      Use My Location
                    </Button>
                  </div>
                </div>
                <LocationPickerClient
                  latitude={latitude}
                  longitude={longitude}
                  isSensitive={isSensitive}
                  onChange={(lat, lng) => {
                    setLatitude(lat);
                    setLongitude(lng);
                  }}
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <input
                  type="checkbox"
                  checked={isSensitive}
                  onChange={(e) => setIsSensitive(e.target.checked)}
                  className="mt-0.5 h-4 w-4 text-[#0f4c5c]"
                />
                <span className="text-xs leading-relaxed text-slate-700">
                  <strong className="inline-flex items-center gap-1 text-slate-900">
                    <Shield className="h-3.5 w-3.5 text-[#0f4c5c]" />
                    Sensitive location (extra privacy masking)
                  </strong>
                  <br />
                  Expands the public zone to ±450m and removes leading street numbers. Exact
                  coordinates are stored privately and never exposed publicly.
                </span>
              </label>
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <label htmlFor="photo" className="block text-sm font-medium text-slate-700">
                  Optional photograph (JPEG, PNG, WebP · max 5 MB)
                </label>
                {photoPreview ? (
                  <div className="relative mt-2 overflow-hidden rounded-xl border border-slate-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoPreview}
                      alt="Upload preview"
                      className="max-h-64 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={clearPhoto}
                      aria-label="Remove selected photo"
                      className="absolute top-2 right-2 rounded-full bg-slate-900/75 p-1.5 text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <label
                    htmlFor="photo"
                    className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center hover:border-[#0f4c5c]/50"
                  >
                    <Camera className="h-7 w-7 text-slate-400" />
                    <span className="mt-2 text-sm font-medium text-slate-700">
                      Click to upload a photo
                    </span>
                    <span className="mt-0.5 text-xs text-slate-500">
                      Magic-byte verified. Visible only to you and authorized staff until approved.
                    </span>
                    <input
                      id="photo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <h3 className="font-semibold text-slate-900">Review Summary</h3>
                <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-500">Title</dt>
                    <dd className="font-medium text-slate-900">{title}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Category / Urgency</dt>
                    <dd className="font-medium text-slate-900">
                      {category}
                      {subcategory ? ` (${subcategory})` : ''} · {urgency}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-slate-500">Location &amp; Privacy</dt>
                    <dd className="font-medium text-slate-900">
                      {approximateLocation} ({isSensitive ? '±450m sensitive zone' : '±250m standard zone'})
                    </dd>
                  </div>
                </dl>
              </div>
            </>
          )}

          {/* Wizard Navigation */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-5">
            <div>
              {step > 1 ? (
                <Button type="button" variant="secondary" onClick={() => setStep((s) => (s - 1) as 1 | 2)}>
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
              ) : (
                <Button type="button" variant="secondary" onClick={() => router.back()}>
                  Cancel
                </Button>
              )}
            </div>
            <div>
              {step < 3 ? (
                <Button key="wizard-next-btn" type="button" onClick={handleNext}>
                  Next Step
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  key="wizard-submit-btn"
                  type="button"
                  onClick={() => handleSubmit()}
                  loading={submitting}
                  size="lg"
                >
                  <Send className="h-4 w-4" />
                  Submit Report
                </Button>
              )}
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}

export default function SubmitReportPage() {
  return (
    <ProtectedRoute>
      <SubmitReportWizard />
    </ProtectedRoute>
  );
}
