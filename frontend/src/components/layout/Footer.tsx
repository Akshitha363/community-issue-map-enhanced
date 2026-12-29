import React from 'react';
import Link from 'next/link';
import { MapPin, Shield } from 'lucide-react';

export function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2 text-slate-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0f4c5c] text-white">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-sm font-bold">Community Issue Map</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              CM-PROJ-038 (TEAM-34161). A transparent neighborhood reporting and civic
              coordination platform built with privacy-first approximate location sharing.
            </p>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              Explore
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li>
                <Link href="/map" className="hover:text-[#0f4c5c]">
                  Interactive Issue Map
                </Link>
              </li>
              <li>
                <Link href="/issues" className="hover:text-[#0f4c5c]">
                  Public Issues Directory
                </Link>
              </li>
              <li>
                <Link href="/submit" className="hover:text-[#0f4c5c]">
                  Submit a Report
                </Link>
              </li>
              <li>
                <Link href="/my-reports" className="hover:text-[#0f4c5c]">
                  My Submitted Reports
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              Demo Notice &amp; Privacy
            </h3>
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#0f4c5c]" aria-hidden="true" />
              <span>
                All seeded locations, issues, and accounts are fictional demonstration records.
                No real municipal authority is integrated. Exact submitted coordinates are
                generalized before public display.
              </span>
            </div>
          </div>
        </div>
        <div className="mt-8 border-t border-slate-100 pt-5 text-center text-xs text-slate-400">
          Community Issue Map &middot; Map tiles &copy; OpenStreetMap contributors
        </div>
      </div>
    </footer>
  );
}
