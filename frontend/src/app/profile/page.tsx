'use client';

import React, { useEffect, useState } from 'react';
import { Bell, KeyRound, Save, Trash2, User } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, ApiClientError } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/ToastProvider';

function ProfileContent() {
  const { user, refreshUser } = useAuth();
  const { notify } = useToast();

  const [name, setName] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [subs, setSubs] = useState<{ id: string; areaName: string; createdAt: string }[]>([]);
  const [newArea, setNewArea] = useState('');
  const [savingSub, setSavingSub] = useState(false);

  const loadSubs = async () => {
    try {
      const res = await apiRequest<{ id: string; areaName: string; createdAt: string }[]>(
        '/community/subscriptions'
      );
      setSubs(res.data);
    } catch {
      // keep silent
    }
  };

  useEffect(() => {
    loadSubs();
  }, []);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newArea.trim().length < 2) return;
    setSavingSub(true);
    try {
      await apiRequest('/community/subscriptions', {
        method: 'POST',
        body: { areaName: newArea.trim() }
      });
      setNewArea('');
      await loadSubs();
      notify('Subscribed to neighborhood updates.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to subscribe.', 'error');
    } finally {
      setSavingSub(false);
    }
  };

  const handleUnsubscribe = async (id: string) => {
    try {
      await apiRequest(`/community/subscriptions/${id}`, { method: 'DELETE' });
      setSubs((prev) => prev.filter((s) => s.id !== id));
      notify('Unsubscribed from neighborhood.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to unsubscribe.', 'error');
    }
  };

  useEffect(() => {
    if (user) {
      setName(user.name);
      setNeighborhood(user.neighborhood || '');
      setPhone(user.phone || '');
    }
  }, [user]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      await apiRequest('/auth/profile', {
        method: 'PATCH',
        body: {
          name: name.trim(),
          neighborhood: neighborhood.trim(),
          phone: phone.trim()
        }
      });
      await refreshUser();
      notify('Profile updated successfully.', 'success');
    } catch (err) {
      setProfileError(err instanceof ApiClientError ? err.message : 'Unable to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setSavingPassword(true);
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword }
      });
      setCurrentPassword('');
      setNewPassword('');
      notify('Password updated successfully.', 'success');
    } catch (err) {
      setPasswordError(err instanceof ApiClientError ? err.message : 'Unable to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Account &amp; Profile</h1>
      <p className="mt-1 text-sm text-slate-600">
        Manage your personal contact details and security credentials. Contact information is never
        exposed publicly.
      </p>

      <div className="mt-6 space-y-6">
        <Card className="p-6">
          <div className="mb-4 flex items-center gap-2">
            <User className="h-5 w-5 text-[#0f4c5c]" />
            <h2 className="text-lg font-semibold text-slate-900">Profile Details</h2>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            {profileError && <ErrorBanner message={profileError} />}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profEmail" className="block text-sm font-medium text-slate-700">
                  Email (read-only)
                </label>
                <input
                  id="profEmail"
                  type="email"
                  disabled
                  value={user?.email || ''}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm text-slate-500"
                />
              </div>
              <div>
                <label htmlFor="profRole" className="block text-sm font-medium text-slate-700">
                  Assigned Role
                </label>
                <input
                  id="profRole"
                  type="text"
                  disabled
                  value={(user?.role || '').toUpperCase()}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-semibold text-slate-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="profName" className="block text-sm font-medium text-slate-700">
                Full name
              </label>
              <input
                id="profName"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profHood" className="block text-sm font-medium text-slate-700">
                  Neighborhood
                </label>
                <input
                  id="profHood"
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="profPhone" className="block text-sm font-medium text-slate-700">
                  Phone (private)
                </label>
                <input
                  id="profPhone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={savingProfile}>
                <Save className="h-4 w-4" />
                Save Profile
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-6">
          <div className="mb-3 flex items-center gap-2">
            <Bell className="h-5 w-5 text-[#0f4c5c]" />
            <h2 className="text-lg font-semibold text-slate-900">Neighborhood Subscriptions</h2>
          </div>
          <p className="mb-4 text-xs text-slate-600">
            Receive real-time and persisted alerts when new issues are approved in neighborhoods you
            care about (for example: North Quarter, Greenway District, Central Ward).
          </p>
          <form onSubmit={handleSubscribe} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              placeholder="Enter neighborhood or district name..."
              aria-label="Neighborhood name"
              className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
            />
            <Button type="submit" loading={savingSub}>
              Subscribe
            </Button>
          </form>
          {subs.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">No active neighborhood subscriptions yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {subs.map((sub) => (
                <li key={sub.id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                  <span className="font-medium text-slate-800">{sub.areaName}</span>
                  <button
                    type="button"
                    onClick={() => handleUnsubscribe(sub.id)}
                    aria-label={`Unsubscribe from ${sub.areaName}`}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-6">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#0f4c5c]" />
            <h2 className="text-lg font-semibold text-slate-900">Change Password</h2>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-4">
            {passwordError && <ErrorBanner message={passwordError} />}

            <div>
              <label htmlFor="curPwd" className="block text-sm font-medium text-slate-700">
                Current password
              </label>
              <input
                id="curPwd"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="newPwd" className="block text-sm font-medium text-slate-700">
                New password (min 8 chars, letters &amp; numbers)
              </label>
              <input
                id="newPwd"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="secondary" loading={savingPassword}>
                Update Password
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <ProfileContent />
    </ProtectedRoute>
  );
}
