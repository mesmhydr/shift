'use client';

import { useState } from 'react';
import { api, setToken } from '@/lib/shiftops-client';
import { fx, ensureNotifPermission } from '@/lib/shiftops-fx';

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    fx.tap();
    try {
      const { token } = await api('/auth/login', {
        method: 'POST',
        body: { username: username.trim().toLowerCase() },
      });
      setToken(token);
      fx.success();
      // Prompt for notification permission on successful login (user gesture)
      ensureNotifPermission();
      await onLogin();
    } catch (err) {
      fx.error();
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6" style={{ background: '#F5F5F7' }}>
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-10">
          <img
            src="/united-logo.png"
            alt="United Lobby Hub (LHR)"
            className="w-16 h-16 rounded-2xl mb-4 shadow-sm object-cover"
          />
          <h1 className="text-[26px] font-bold tracking-tight text-[#1D1D1F] text-center">United Lobby Hub (LHR)</h1>
          <p className="text-[15px] font-medium text-[#8E8E93] mt-1 text-center">Supervisor Operations Console</p>
        </div>

        <form onSubmit={submit} className="bg-white rounded-2xl overflow-hidden" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.04)' }}>
          <div className="px-4 py-3">
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username"
              className="w-full bg-transparent outline-none text-[17px] text-[#1D1D1F] placeholder:text-[#8E8E93]"
              autoComplete="username"
              required
            />
          </div>
        </form>

        {error && (
          <div className="mt-3 text-[14px] text-[#FF3B30] text-center">{error}</div>
        )}

        <button
          onClick={submit}
          disabled={loading}
          className="w-full mt-4 rounded-xl py-3.5 text-[17px] font-semibold text-white disabled:opacity-50 active:opacity-80 transition"
          style={{ background: '#007AFF' }}
        >
          {loading ? 'Signing in…' : 'Sign In'}
        </button>
      </div>
    </div>
  );
}

