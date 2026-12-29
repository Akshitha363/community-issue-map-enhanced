import React from 'react';
import { ArrowRight, Clock, User } from 'lucide-react';
import { HistoryEntryDTO } from '@/types';
import { formatActionLabel, formatDateTime } from '@/lib/format';

export function StatusTimeline({ entries }: { entries: HistoryEntryDTO[] }) {
  if (!entries.length) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
        No status history entries recorded yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-5 border-l-2 border-slate-200 pl-6">
      {entries.map((entry) => {
        const actorName = entry.actorName || entry.actor?.name || 'System';
        const actorRole = entry.actorRole || entry.actor?.role || '';
        return (
          <li key={entry.id} className="relative">
            <span
              className="absolute -left-[31px] top-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-[#0f4c5c] ring-2 ring-[#0f4c5c]/20"
              aria-hidden="true"
            />
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {formatActionLabel(entry.action)}
                  </span>
                  {entry.previousStatus && (
                    <span className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                      {entry.previousStatus}
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <strong className="text-slate-900">{entry.newStatus}</strong>
                    </span>
                  )}
                  {!entry.previousStatus && (
                    <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0f4c5c] border border-slate-200">
                      {entry.newStatus}
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" />
                  {formatDateTime(entry.createdAt)}
                </span>
              </div>

              {entry.remarks && (
                <p className="mt-2 text-sm leading-relaxed text-slate-700">{entry.remarks}</p>
              )}

              {(entry.previousAssignee || entry.newAssignee) && (
                <p className="mt-1.5 text-xs text-slate-600">
                  Assignment:{' '}
                  {entry.previousAssignee ? (
                    <span>
                      <strong>{entry.previousAssignee}</strong> &rarr;{' '}
                      <strong>{entry.newAssignee || 'Unassigned'}</strong>
                    </span>
                  ) : (
                    <strong>{entry.newAssignee}</strong>
                  )}
                </p>
              )}

              <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                <User className="h-3 w-3" />
                <span>{actorName}</span>
                {actorRole && (
                  <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-medium uppercase text-slate-600">
                    {actorRole}
                  </span>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
