'use client';

import React, { useEffect, useState } from 'react';
import { ImageOff, Loader2 } from 'lucide-react';
import { fetchAuthorizedBlobUrl } from '@/lib/api';

export function ProtectedPhoto({
  photoUrl,
  alt,
  className = 'h-64 w-full rounded-xl object-cover'
}: {
  photoUrl: string | null;
  alt: string;
  className?: string;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!photoUrl) return;
    let active = true;
    let created: string | null = null;

    fetchAuthorizedBlobUrl(photoUrl)
      .then((url) => {
        created = url;
        if (active) setObjectUrl(url);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [photoUrl]);

  if (!photoUrl) return null;

  if (error) {
    return (
      <div className="flex h-44 w-full flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
        <ImageOff className="mb-1.5 h-5 w-5 text-slate-400" />
        Photo unavailable
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <div className="flex h-44 w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  // eslint-disable-next-line @next/next/no-img-element
  return <img src={objectUrl} alt={alt} className={className} />;
}
