'use client';

import { useEffect, useState } from 'react';
import { api, getToken, setToken } from '@/lib/shiftops-client';
import { ensureNotifPermission } from '@/lib/shiftops-fx';
import Login from '@/components/shiftops/Login';
import Supervisor from '@/components/shiftops/Supervisor';

export default function Page() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [splashActive, setSplashActive] = useState(true);
  const [splashFading, setSplashFading] = useState(false);

  const loadMe = async () => {
    if (!getToken()) { setUser(null); setLoading(false); return; }
    try {
      const { user } = await api('/auth/me');
      if (user && user.role !== 'supervisor') {
        // United Lobby Hub (LHR) is supervisor-controlled only.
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
    const startTime = Date.now();
    api('/seed', { method: 'POST' }).catch(() => {});
    loadMe().finally(() => {
      const elapsed = Date.now() - startTime;
      const minDisplayTime = 1200;
      const remaining = Math.max(0, minDisplayTime - elapsed);
      setTimeout(() => {
        setSplashFading(true);
        setTimeout(() => setSplashActive(false), 500);
      }, remaining);
    });
  }, []);

  const handleLogout = async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch {}
    setToken(null);
    setUser(null);
  };

  return (
    <>
      {splashActive && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center select-none transition-opacity duration-500 ease-out overflow-hidden ${
            splashFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          style={{ backgroundColor: '#0103C4' }}
        >
          <div className="relative w-full h-full max-w-[440px] max-h-[960px] flex items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-300">
            <img
              src="/splash.png"
              alt="United Lobby Hub (LHR)"
              className="w-full h-full object-contain pointer-events-none"
            />
          </div>
        </div>
      )}

      {loading ? (
        <div className="min-h-screen bg-[#0103C4]" />
      ) : !user ? (
        <Login onLogin={loadMe} />
      ) : (
        <Supervisor user={user} onLogout={handleLogout} />
      )}
    </>
  );
}

