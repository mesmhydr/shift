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
    <div className="min-h-screen flex flex-col items-center justify-center px-6" style={{ background: '#F2F2F7' }}>
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div
            className="w-16 h-16 rounded-2xl mb-4 bg-[#007AFF] text-white flex items-center justify-center font-display text-[22px] font-bold tracking-tight"
            style={{ boxShadow: '0 8px 24px rgba(0, 122, 255, 0.24)' }}
          >
            SO
          </div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-[#1D1D1F] text-center">
            ShiftOps
          </h1>
          <p className="text-[15px] font-medium text-[#8E8E93] mt-1 text-center">
            Supervisor Operations Console
          </p>
        </div>

        <form
          onSubmit={submit}
          className="bg-white rounded-2xl overflow-hidden border border-black/[0.04] focus-within:ring-2 focus-within:ring-[#007AFF]/20 transition-shadow"
          style={{ boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)' }}
        >
          <div className="px-4 py-3.5 min-h-[48px] flex items-center">
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Supervisor username"
              className="w-full bg-transparent outline-none text-[17px] text-[#1D1D1F] placeholder:text-[#8E8E93]"
              autoComplete="username"
              required
            />
          </div>
        </form>

        {error && (
          <div className="mt-3 px-3.5 py-2.5 rounded-xl bg-[#FF3B30]/10 text-[14px] font-medium text-[#FF3B30] text-center">
            {error}
          </div>
        )}

        <button
          onClick={submit}
          disabled={loading}
          className="w-full mt-4 min-h-[48px] rounded-2xl py-3.5 text-[17px] font-semibold text-white disabled:opacity-50 active:scale-[0.98] transition-all duration-150"
          style={{
            background: '#007AFF',
            boxShadow:
              '0 6px 20px rgba(0, 122, 255, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.3)',
          }}
        >
          {loading ? 'Signing in…' : 'Sign In'}
        </button>
      </div>
    </div>
  );
}

