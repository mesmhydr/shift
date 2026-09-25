'use client';

import { useEffect, useState } from 'react';
import { api, getToken, setToken } from '@/lib/shiftops-client';
import { ensureNotifPermission } from '@/lib/shiftops-fx';
import Login from '@/components/shiftops/Login';
import Supervisor from '@/components/shiftops/Supervisor';

export default function Page() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);

  const loadMe = async () => {
    if (!getToken()) { setUser(null); setLoading(false); return; }
    try {
      const { user } = await api('/auth/me');
      if (user && user.role !== 'supervisor') {
        // ShiftOps is supervisor-controlled only.
        setToken(null);
        setUser(null);
      } else {
        setUser(user);
        ensureNotifPermission();
      }
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api('/seed', { method: 'POST' }).catch(() => {});
    loadMe();
  }, []);

  const handleLogout = async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch {}
    setToken(null);
    setUser(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F2F2F7]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#007AFF] border-t-transparent animate-spin" />
          <div className="text-[#8E8E93] text-[13px] font-medium tracking-tight">ShiftOps</div>
        </div>
      </div>
    );
  }

  if (!user) return <Login onLogin={loadMe} />;
  return <Supervisor user={user} onLogout={handleLogout} />;
}

