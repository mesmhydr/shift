'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { todayStr } from '@/lib/date';
import { api } from '@/lib/shiftops-client';
import { fx, getHaptics, setHaptics, getSounds, setSounds } from '@/lib/shiftops-fx';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { GlassSearch } from '@/components/liquid-glass/glass-search';
import {
  GlassMenu,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuSeparator,
  GlassMenuTrigger,
} from '@/components/liquid-glass/glass-menu';
import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass/glass-button-group';
import { GlassActionButton } from '@/components/liquid-glass/glass-action-button';
import { GlassSlideToConfirm } from '@/components/liquid-glass/glass-slide-to-confirm';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import {
  Clock3,
  CalendarDays,
  History,
  Settings,
  Check,
  ChevronRight,
  ChevronLeft,
  Plus,
  Trash2,
  AlertCircle,
  Search,
  RotateCcw,
  LogOut,
  Building2,
  FileSpreadsheet,
  Utensils,
  Coffee,
  BookOpen,
  MoreHorizontal,
} from 'lucide-react';

// ============================================================================
// FORMATTERS & FAST CLOCK
// ============================================================================
function fmtTime(d) {
  if (!d) return '';
  const t = new Date(d);
  return t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function fmtDateHeading(d) {
  const t = new Date(d);
  return t.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
}

function fmtDuration(totalSec) {
  if (!totalSec || totalSec <= 0) return '0m';
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function fmtDurationShort(totalSec) {
  if (!totalSec || totalSec <= 0) return '0m';
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function useFastClock(serverOffset = 0) {
  const [now, setNow] = useState(Date.now() - serverOffset);
  useEffect(() => {
    setNow(Date.now() - serverOffset);
    const id = setInterval(() => setNow(Date.now() - serverOffset), 1000);
    return () => clearInterval(id);
  }, [serverOffset]);
  return now;
}

function elapsedSec(startAt, now) {
  if (!startAt) return '0m 00s';
  const diffMs = now - new Date(startAt).getTime();
  const total = Math.max(0, Math.floor(diffMs / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function getInitials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getAvatarTone(state) {
  switch (state) {
    case 'WORKING':
      return 'bg-[#34C759]/12 text-[#248A3D]';
    case 'LUNCH':
    case 'TEA':
      return 'bg-[#FF9500]/12 text-[#C96A00]';
    case 'LESSON':
      return 'bg-[#AF52DE]/12 text-[#8944AB]';
    case 'LEFT_EARLY':
      return 'bg-[#FF3B30]/12 text-[#D70015]';
    default:
      return 'bg-[#007AFF]/[0.08] text-[#007AFF]';
  }
}

// ============================================================================
// APPLE RESTRAINED EMPLOYEE CARD
// ============================================================================
function EmployeeRow({
  emp,
  now,
  onAction,
  onOpenLesson,
  onOpenEarlyLeave,
  onOpenMore,
  onOpenTimeline,
}) {
  const { state, currentSessionStart, currentExpectedDurationMin, totals } = emp;
  const [confirmingLogin, setConfirmingLogin] = useState(false);

  // Status indicator
  const renderStatus = () => {
    switch (state) {
      case 'NOT_LOGGED_IN':
        return (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#8E8E93]" />
            <span className="text-[13px] font-medium text-[#8E8E93]">Not Logged In</span>
          </div>
        );

      case 'WORKING':
        return (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#34C759]" />
            <span className="text-[13px] font-medium text-black">Working</span>
            {emp.loginTime && (
              <span className="text-[13px] text-[#8E8E93]">
                · Since {fmtTime(emp.loginTime)}
              </span>
            )}
            {totals?.workingSec > 0 && (
              <span className="text-[12px] text-[#8E8E93] ml-auto">
                ({fmtDurationShort(totals.workingSec)})
              </span>
            )}
          </div>
        );

      case 'LUNCH':
        return (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#FF9500] animate-pulse" />
            <span className="text-[13px] font-semibold text-black">On Lunch</span>
            <span className="text-[13px] font-mono text-[#FF9500] tabular-nums">
              · {elapsedSec(currentSessionStart, now)}
            </span>
          </div>
        );

      case 'TEA':
        return (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#FF9500] animate-pulse" />
            <span className="text-[13px] font-semibold text-black">On Tea</span>
            <span className="text-[13px] font-mono text-[#FF9500] tabular-nums">
              · {elapsedSec(currentSessionStart, now)}
            </span>
          </div>
        );

      case 'LESSON':
        return (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#AF52DE] animate-pulse" />
            <span className="text-[13px] font-semibold text-black">On Lesson</span>
            <span className="text-[13px] font-mono text-[#AF52DE] tabular-nums">
              · {elapsedSec(currentSessionStart, now)}
            </span>
            {currentExpectedDurationMin && (
              <span className="text-[11px] text-[#8E8E93]">
                (Exp {currentExpectedDurationMin}m)
              </span>
            )}
          </div>
        );

      case 'LEFT_EARLY':
        return (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#FF3B30]" />
            <span className="text-[13px] font-semibold text-[#FF3B30]">Left Early</span>
            {emp.earlyLeaveTime && (
              <span className="text-[12px] text-[#8E8E93]">
                · {fmtTime(emp.earlyLeaveTime)}
              </span>
            )}
          </div>
        );

      case 'LOGGED_OUT':
        return (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#8E8E93]" />
            <span className="text-[13px] font-medium text-[#8E8E93]">Logged Out</span>
            {emp.loginTime && emp.logoutTime && (
              <span className="text-[12px] text-[#8E8E93]">
                · {fmtTime(emp.loginTime)} – {fmtTime(emp.logoutTime)}
              </span>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div
      className="bg-white rounded-2xl p-4 border border-black/[0.04] transition-shadow"
      style={{ boxShadow: '0 2px 12px rgba(0, 0, 0, 0.03)' }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-full shrink-0 flex items-center justify-center font-display text-[13px] font-bold tracking-tight ${getAvatarTone(
              state
            )}`}
          >
            {getInitials(emp.name)}
          </div>
          <div className="min-w-0">
            <div className="font-display text-[17px] font-semibold text-[#1D1D1F] tracking-tight flex items-center gap-1.5 truncate">
              <span className="truncate">{emp.name}</span>
              {totals?.correctionCount > 0 && (
                <span className="font-rounded text-[10px] text-[#FF9500] font-semibold bg-[#FF9500]/10 px-1.5 py-0.5 rounded-full shrink-0">
                  {totals.correctionCount} corr
                </span>
              )}
            </div>
            <div className="text-[13px] text-[#8E8E93] mt-0.5 truncate">
              {emp.designation || 'CSR'} · {emp.shift || 'Morning Shift'} · @{emp.username}
            </div>
          </div>
        </div>

        <GlassMenu>
          <GlassMenuTrigger
            aria-label="More options"
            className="w-10 h-10 px-0 text-[#8E8E93]"
          >
            <MoreHorizontal size={18} />
          </GlassMenuTrigger>
          <GlassMenuContent align="end">
            {state === 'WORKING' && (
              <>
                <GlassMenuItem onSelect={() => onAction(emp, 'logout')}>
                  Log Out
                </GlassMenuItem>
                <GlassMenuItem destructive onSelect={() => onOpenEarlyLeave(emp)}>
                  Record Early Leave
                </GlassMenuItem>
                <GlassMenuItem onSelect={() => onAction(emp, 'login_undo')}>
                  Undo Login
                </GlassMenuItem>
                <GlassMenuSeparator />
              </>
            )}
            <GlassMenuItem onSelect={() => onOpenTimeline(emp)}>
              View Event History
            </GlassMenuItem>
          </GlassMenuContent>
        </GlassMenu>
      </div>

      {/* Current State indicator */}
      <div className="mt-2.5 pb-3 border-b border-[#E5E5EA]/60">
        {renderStatus()}
      </div>

      {/* Action Buttons */}
      <div className="mt-3">
        {state === 'NOT_LOGGED_IN' && !confirmingLogin && (
          <button
            onClick={() => {
              fx.tap();
              setConfirmingLogin(true);
            }}
            className="w-full h-11 rounded-full bg-[#007AFF] text-white text-[15px] font-semibold shadow-[0_4px_14px_rgba(0,122,255,0.28)] active:scale-[0.98] transition-all flex items-center justify-center"
          >
            Log In
          </button>
        )}

        {state === 'NOT_LOGGED_IN' && confirmingLogin && (
          <SlideToConfirmPill
            onConfirm={async () => {
              await onAction(emp, 'login');
              setConfirmingLogin(false);
            }}
          />
        )}

        {state === 'WORKING' && (
          <div className="transition-all duration-500 ease-out animate-in fade-in zoom-in-95">
            <GlassButtonGroup aria-label="Employee actions" className="w-full [&_[role=button]]:flex-1">
            <GlassButtonGroupItem onClick={() => onAction(emp, 'lunch_start')}>
              <Utensils size={15} strokeWidth={2} />
              <span>Lunch</span>
            </GlassButtonGroupItem>
            <GlassButtonGroupItem onClick={() => onAction(emp, 'tea_start')}>
              <Coffee size={15} strokeWidth={2} />
              <span>Tea</span>
            </GlassButtonGroupItem>
            <GlassButtonGroupItem onClick={() => onOpenLesson(emp)}>
              <BookOpen size={15} strokeWidth={2} />
              <span>Lesson</span>
            </GlassButtonGroupItem>
            <GlassButtonGroupItem onClick={() => onOpenMore(emp)}>
              <MoreHorizontal size={15} strokeWidth={2} />
              <span>More</span>
            </GlassButtonGroupItem>
          </GlassButtonGroup>
          </div>
        )}

        {(state === 'LUNCH' || state === 'TEA' || state === 'LESSON') && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (state === 'LUNCH') onAction(emp, 'lunch_return');
                else if (state === 'TEA') onAction(emp, 'tea_return');
                else if (state === 'LESSON') onAction(emp, 'lesson_return');
              }}
              className="flex-1 py-2.5 bg-[#007AFF] text-white rounded-[12px] text-[15px] font-semibold active:opacity-85 transition-opacity"
            >
              Return to Work
            </button>
            <button
              onClick={() => {
                if (state === 'LUNCH') onAction(emp, 'lunch_undo');
                else if (state === 'TEA') onAction(emp, 'tea_undo');
                else if (state === 'LESSON') onAction(emp, 'lesson_undo');
              }}
              className="px-4 py-2.5 bg-[#F2F2F7] text-[#FF3B30] rounded-[12px] text-[15px] font-semibold active:bg-[#E5E5EA] transition-colors"
            >
              Undo
            </button>
          </div>
        )}

        {(state === 'LEFT_EARLY' || state === 'LOGGED_OUT') && (
          <div className="flex items-center justify-between">
            <div className="text-[12px] text-[#8E8E93]">
              {totals?.workingSec > 0 && `Work: ${fmtDurationShort(totals.workingSec)}`}
            </div>
            <button
              onClick={() => {
                const actionLabel = state === 'LEFT_EARLY' ? 'early leave' : 'logout';
                if (!window.confirm(`Undo ${actionLabel} for ${emp.name} and reopen their shift?`)) {
                  return;
                }
                if (state === 'LEFT_EARLY') onAction(emp, 'early_leave_undo');
                else onAction(emp, 'logout_undo');
              }}
              className="px-3 py-1.5 bg-[#F2F2F7] text-[#007AFF] rounded-[8px] text-[13px] font-semibold active:bg-[#E5E5EA]"
            >
              Undo
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
function SlideToConfirmPill({ onConfirm }) {
  const trackRef = useRef(null);
  const thumbRef = useRef(null);
  const fillRef = useRef(null);
  const [pending, setPending] = useState(false);
  const dragState = useRef({ active: false, startX: 0, currentX: 0, maxX: 0 });

  const applyTransform = (x, animate) => {
    const thumb = thumbRef.current;
    const fill = fillRef.current;
    if (thumb) {
      thumb.style.transition = animate ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
      thumb.style.transform = `translate3d(${x}px, 0, 0)`;
    }
    if (fill) {
      fill.style.transition = animate ? 'width 260ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
      fill.style.width = x > 0 ? `${x + 44}px` : '0px';
    }
  };

  const handlePointerDown = (e) => {
    if (pending) return;
    const track = trackRef.current;
    if (!track) return;
    dragState.current.maxX = Math.max(0, track.clientWidth - 48);
    dragState.current.startX = e.clientX - dragState.current.currentX;
    dragState.current.active = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragState.current.active || pending) return;
    const next = Math.max(0, Math.min(dragState.current.maxX, e.clientX - dragState.current.startX));
    dragState.current.currentX = next;
    applyTransform(next, false);
  };

  const handlePointerUp = async () => {
    if (!dragState.current.active || pending) return;
    dragState.current.active = false;
    const { currentX, maxX } = dragState.current;
    if (maxX > 0 && currentX >= maxX * 0.75) {
      dragState.current.currentX = maxX;
      applyTransform(maxX, true);
      setPending(true);
      try {
        await onConfirm();
      } finally {
        setPending(false);
        dragState.current.currentX = 0;
        applyTransform(0, true);
      }
    } else {
      dragState.current.currentX = 0;
      applyTransform(0, true);
    }
  };

  return (
    <div
      ref={trackRef}
      className="relative w-full h-11 rounded-full bg-[#007AFF]/12 border border-[#007AFF]/20 overflow-hidden select-none flex items-center justify-center touch-none"
    >
      <div
        ref={fillRef}
        className="absolute inset-y-0 left-0 bg-[#007AFF] rounded-full"
        style={{ width: '0px' }}
      />
      <span className="relative z-10 text-[14px] font-semibold pointer-events-none transition-colors duration-200" style={{ color: pending ? '#FFFFFF' : '#007AFF' }}>
        {pending ? 'Logged In ✓' : 'Slide to Log In'}
      </span>
      <div
        ref={thumbRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ transform: 'translate3d(0px, 0, 0)' }}
        className="absolute left-1 top-1 w-9 h-9 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.16)] flex items-center justify-center text-[#007AFF] cursor-grab active:cursor-grabbing z-20 will-change-transform"
      >
        <ChevronRight size={18} strokeWidth={2.5} />
      </div>
    </div>
  );
}

// TAB 1: TODAY (ZERO DELAY OPTIMISTIC OPERATIONS)
// ============================================================================
function TodayTab({ currentAreaId, areas, onSwitchArea }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [serverOffset, setServerOffset] = useState(0);
  const [filterState, setFilterState] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Sheet states
  const [activeLessonEmp, setActiveLessonEmp] = useState(null);
  const [earlyLeaveSelectEmp, setEarlyLeaveSelectEmp] = useState(null);
  const [selectedLeaveType, setSelectedLeaveType] = useState(null);
  const [activeEarlyLeaveEmp, setActiveEarlyLeaveEmp] = useState(null);
  const [activeMoreEmp, setActiveMoreEmp] = useState(null);
  const [activeTimelineEmp, setActiveTimelineEmp] = useState(null);

  const now = useFastClock(serverOffset);
  const notifiedOvertimeRef = useRef(new Set());
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [overtimeAlerts, setOvertimeAlerts] = useState([]);

  const requestNotifPermission = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
    } catch {}
  };

  useEffect(() => {
    if (!data?.employees?.length) return;
    const labels = { LUNCH: 'Lunch', TEA: 'Tea', LESSON: 'Lesson' };
    for (const emp of data.employees) {
      if (!['LUNCH', 'TEA', 'LESSON'].includes(emp.state)) continue;
      if (!emp.currentSessionStart || !emp.currentExpectedDurationMin) continue;
      const startMs = new Date(emp.currentSessionStart).getTime();
      const elapsedSec = Math.floor((now - startMs) / 1000);
      const limitSec = emp.currentExpectedDurationMin * 60;
      if (elapsedSec <= limitSec) continue;

      const key = `${emp.id}-${emp.currentSessionStart}`;
      if (notifiedOvertimeRef.current.has(key)) continue;
      notifiedOvertimeRef.current.add(key);

      const typeLabel = labels[emp.state] || emp.state;
      const title = `${emp.name} exceeded ${typeLabel} time`;
      const body = `Expected ${emp.currentExpectedDurationMin}m — still away.`;

      fx.tap();
      setOvertimeAlerts((prev) => [{ key, title, body }, ...prev].slice(0, 3));

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready
            .then((reg) =>
              reg.showNotification(title, {
                body,
                icon: '/apple-touch-icon.png',
                badge: '/favicon-32x32.png',
                tag: key,
                renotify: true,
              })
            )
            .catch(() => new Notification(title, { body }));
        } else {
          new Notification(title, { body });
        }
      }
    }
  }, [now, data?.employees]);

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api(`/today?areaId=${currentAreaId}&date=${todayStr()}`);
      if (res.serverTime) {
        setServerOffset(Date.now() - new Date(res.serverTime).getTime());
      }
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentAreaId) loadData();
  }, [currentAreaId]);

  // INSTANT OPTIMISTIC ACTION (0ms UI latency)
  const handleOptimisticAction = (emp, action, payload = {}) => {
    fx.tap();
    const prevEmployees = data?.employees ? [...data.employees] : [];
    const currentTime = new Date();

    let nextState = emp.state;
    let nextSessionStart = emp.currentSessionStart;
    let nextExpectedDurationMin = emp.currentExpectedDurationMin;
    let nextLoginTime = emp.loginTime;
    let nextLogoutTime = emp.logoutTime;
    let nextEarlyLeaveTime = emp.earlyLeaveTime;

    if (action === 'login') {
      nextState = 'WORKING';
      nextLoginTime = currentTime;
      nextSessionStart = currentTime;
    } else if (action === 'lunch_start') {
      nextState = 'LUNCH';
      nextSessionStart = currentTime;
    } else if (action === 'lunch_return') {
      nextState = 'WORKING';
      nextSessionStart = currentTime;
    } else if (action === 'lunch_undo') {
      nextState = 'WORKING';
      nextSessionStart = emp.loginTime || currentTime;
    } else if (action === 'tea_start') {
      nextState = 'TEA';
      nextSessionStart = currentTime;
    } else if (action === 'tea_return') {
      nextState = 'WORKING';
      nextSessionStart = currentTime;
    } else if (action === 'tea_undo') {
      nextState = 'WORKING';
      nextSessionStart = emp.loginTime || currentTime;
    } else if (action === 'lesson_start') {
      nextState = 'LESSON';
      nextSessionStart = currentTime;
      nextExpectedDurationMin = payload.expectedDurationMin || 60;
    } else if (action === 'lesson_return') {
      nextState = 'WORKING';
      nextSessionStart = currentTime;
      nextExpectedDurationMin = null;
    } else if (action === 'lesson_undo') {
      nextState = 'WORKING';
      nextSessionStart = emp.loginTime || currentTime;
      nextExpectedDurationMin = null;
    } else if (action === 'early_leave') {
      nextState = 'LEFT_EARLY';
      nextEarlyLeaveTime = currentTime;
    } else if (action === 'early_leave_undo') {
      nextState = 'WORKING';
      nextEarlyLeaveTime = null;
    } else if (action === 'logout') {
      nextState = 'LOGGED_OUT';
      nextLogoutTime = currentTime;
    } else if (action === 'logout_undo') {
      nextState = 'WORKING';
      nextLogoutTime = null;
    } else if (action === 'login_undo') {
      nextState = 'NOT_LOGGED_IN';
      nextLoginTime = null;
      nextSessionStart = null;
    }

    // Update state SYNCHRONOUSLY -> Instant 0ms visual response
    setData((prev) => {
      if (!prev?.employees) return prev;
      const updated = prev.employees.map((e) => {
        if (e.id !== emp.id) return e;
        return {
          ...e,
          state: nextState,
          currentSessionStart: nextSessionStart,
          currentExpectedDurationMin: nextExpectedDurationMin,
          loginTime: nextLoginTime,
          logoutTime: nextLogoutTime,
          earlyLeaveTime: nextEarlyLeaveTime,
        };
      });
      const summary = {
        totalScheduled: updated.length,
        working: updated.filter((c) => c.state === 'WORKING').length,
        lunch: updated.filter((c) => c.state === 'LUNCH').length,
        tea: updated.filter((c) => c.state === 'TEA').length,
        lesson: updated.filter((c) => c.state === 'LESSON').length,
        leftEarly: updated.filter((c) => c.state === 'LEFT_EARLY').length,
        loggedOut: updated.filter((c) => c.state === 'LOGGED_OUT').length,
        notLoggedIn: updated.filter((c) => c.state === 'NOT_LOGGED_IN').length,
      };
      return { ...prev, employees: updated, summary };
    });

    // Execute in background
    api('/operations/action', {
      method: 'POST',
      body: {
        employeeId: emp.id,
        date: todayStr(),
        areaId: currentAreaId,
        action,
        payload,
      },
    })
      .then((res) => {
        if (res?.state) {
          setData((prev) => {
            if (!prev?.employees) return prev;
            const synced = prev.employees.map((e) => {
              if (e.id !== emp.id) return e;
              return {
                ...e,
                state: res.state.state,
                currentSessionStart: res.state.currentSessionStart,
                currentExpectedDurationMin: res.state.currentExpectedDurationMin,
                loginTime: res.state.loginTime,
                logoutTime: res.state.logoutTime,
                earlyLeaveTime: res.state.earlyLeaveTime,
                earlyLeaveReason: res.state.earlyLeaveReason,
                totals: {
                  workingSec: res.state.totalWorkingSec,
                  lunchSec: res.state.totalLunchSec,
                  teaSec: res.state.totalTeaSec,
                  lessonSec: res.state.totalLessonSec,
                  awaySec: res.state.totalAwaySec,
                  correctionCount: res.state.correctionCount,
                },
                records: {
                  lunch: res.state.lunchRecords,
                  tea: res.state.teaRecords,
                  lesson: res.state.lessonRecords,
                },
              };
            });
            return { ...prev, employees: synced };
          });
        }
      })
      .catch((err) => {
        // Rollback on failure
        setData((prev) => ({ ...prev, employees: prevEmployees }));
        alert('Action could not be saved: ' + err.message);
      });
  };

  const filteredEmployees = useMemo(() => {
    if (!data?.employees) return [];
    return data.employees.filter((e) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          e.name.toLowerCase().includes(q) ||
          (e.username && e.username.toLowerCase().includes(q));
        if (!match) return false;
      }
      if (filterState === 'WORKING') return e.state === 'WORKING';
      if (filterState === 'AWAY')
        return e.state === 'LUNCH' || e.state === 'TEA' || e.state === 'LESSON';
      if (filterState === 'OUT')
        return e.state === 'LEFT_EARLY' || e.state === 'LOGGED_OUT';
      return true;
    });
  }, [data?.employees, filterState, searchQuery]);

  return (
    <div className="pb-28">
      {/* iOS Navigation Header */}
      <div className="px-5 pt-4 pb-1">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-semibold uppercase tracking-wider text-[#8E8E93]">
            {fmtDateHeading(todayStr())}
          </span>
          <div className="flex items-center gap-1 text-[13px] font-medium text-[#007AFF]">
            <Building2 size={14} />
            <select
              value={currentAreaId || ''}
              onChange={(e) => onSwitchArea(e.target.value)}
              className="bg-transparent font-semibold text-[#007AFF] outline-none cursor-pointer"
            >
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <h1 className="font-display text-[34px] font-bold tracking-tight text-[#1D1D1F] mt-0.5">
          Today
        </h1>
        {data?.summary && (
          <div className="grid grid-cols-4 gap-2 mt-3">
            {[
              {
                key: 'ALL',
                label: 'Scheduled',
                value: data.summary.totalScheduled,
                accent: 'text-[#1D1D1F]',
              },
              {
                key: 'WORKING',
                label: 'Working',
                value: data.summary.working,
                accent: 'text-[#248A3D]',
              },
              {
                key: 'AWAY',
                label: 'Away',
                value: data.summary.lunch + data.summary.tea + data.summary.lesson,
                accent: 'text-[#C96A00]',
              },
              {
                key: 'OUT',
                label: 'Done',
                value: data.summary.loggedOut + data.summary.leftEarly,
                accent: 'text-[#007AFF]',
              },
            ].map((stat) => {
              const selected = filterState === stat.key;
              return (
                <button
                  key={stat.key}
                  type="button"
                  onClick={() => {
                    fx.tap();
                    setFilterState(stat.key);
                  }}
                  className={`rounded-2xl px-2.5 py-2 text-left transition-all duration-150 active:scale-[0.97] border ${
                    selected
                      ? 'bg-white border-[#007AFF]/30 shadow-[0_4px_12px_rgba(0,122,255,0.08)]'
                      : 'bg-white/75 border-black/[0.04] shadow-[0_1px_4px_rgba(0,0,0,0.02)]'
                  }`}
                >
                  <div className={`font-display text-[18px] font-bold tabular-nums leading-tight ${stat.accent}`}>
                    {stat.value}
                  </div>
                  <div className="text-[11px] font-medium text-[#8E8E93] mt-0.5 truncate">
                    {stat.label}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Liquid Glass Search Field */}
      <div className="px-4 mt-3">
        <GlassSearch
          label="Search employees"
          placeholder="Search"
          material="tinted"
          className="w-full rounded-[24px] bg-white/90 backdrop-blur-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)]"
          layers={[
            {
              value: 'employees',
              label: 'Employees',
              icon: <Search size={16} />,
              items: (data?.employees || []).map((emp) => ({
                value: emp.id || emp.username || emp.name,
                label: emp.name,
                description: emp.username ? `@${emp.username}` : undefined,
                keywords: [emp.username, emp.currentStatus].filter(Boolean),
              })),
            },
          ]}
          onAction={(item) => {
            fx.tap();
            setSearchQuery(item.label);
          }}
        />

        {/* Liquid Glass Segmented Control */}
        <div className="mt-3">
          <GlassTabs
            aria-label="Employee status filter"
            value={filterState}
            onValueChange={(next) => {
              fx.tap();
              setFilterState(next);
            }}
            size="sm"
            className="w-full [&_[role=radio]]:flex-1"
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'WORKING', label: 'Working' },
              { value: 'AWAY', label: 'Away' },
              { value: 'OUT', label: 'Completed' },
            ]}
          />
        </div>
      </div>

      {/* Employee List */}
      <div className="mt-4 px-4 space-y-3">
        {notifPermission === 'default' && (
          <div className="bg-white rounded-[14px] p-3 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.04)] border border-[#E5E5EA]/70">
            <div className="text-[13px] text-[#1D1D1F]">
              <span className="font-semibold">Overtime Alerts:</span> Enable notifications for iPhone PWA.
            </div>
            <button
              onClick={requestNotifPermission}
              className="ml-3 shrink-0 px-3 py-1.5 bg-[#007AFF] text-white rounded-full text-[12px] font-semibold active:opacity-80"
            >
              Enable
            </button>
          </div>
        )}

        {overtimeAlerts.map((alert) => (
          <div
            key={alert.key}
            className="bg-[#FF3B30]/10 border border-[#FF3B30]/25 rounded-[14px] p-3 flex items-center justify-between"
          >
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[#FF3B30] truncate">{alert.title}</div>
              <div className="text-[12px] text-[#1D1D1F]/70">{alert.body}</div>
            </div>
            <button
              onClick={() => setOvertimeAlerts((prev) => prev.filter((a) => a.key !== alert.key))}
              className="ml-3 shrink-0 text-[12px] font-semibold text-[#FF3B30] px-2 py-1"
            >
              Dismiss
            </button>
          </div>
        ))}
        {loading && !data && (
          <div
            className="bg-white rounded-2xl p-8 text-center border border-black/[0.04]"
            style={{ boxShadow: '0 2px 12px rgba(0, 0, 0, 0.03)' }}
          >
            <div className="w-6 h-6 rounded-full border-2 border-[#007AFF] border-t-transparent animate-spin mx-auto mb-3" />
            <div className="text-[14px] font-medium text-[#8E8E93]">Loading today&apos;s operations…</div>
          </div>
        )}

        {!loading && filteredEmployees.length === 0 && (
          <div
            className="bg-white rounded-2xl p-8 text-center border border-black/[0.04]"
            style={{ boxShadow: '0 2px 12px rgba(0, 0, 0, 0.03)' }}
          >
            <div className="w-11 h-11 rounded-full bg-[#007AFF]/[0.08] text-[#007AFF] flex items-center justify-center mx-auto mb-3">
              <Clock3 size={20} />
            </div>
            <div className="font-display text-[17px] font-semibold text-[#1D1D1F]">
              {searchQuery ? 'No Matching Employees' : 'No Employees Scheduled'}
            </div>
            <div className="text-[13px] text-[#8E8E93] mt-1 max-w-[240px] mx-auto">
              {searchQuery
                ? 'Try clearing your search or switching status filters.'
                : 'Assign CSRs for today in the Roster tab to begin tracking.'}
            </div>
          </div>
        )}

        {filteredEmployees.map((emp) => (
          <EmployeeRow
            key={emp.id}
            emp={emp}
            now={now}
            onAction={handleOptimisticAction}
            onOpenLesson={(e) => setActiveLessonEmp(e)}
            onOpenEarlyLeave={(e) => setActiveEarlyLeaveEmp(e)}
            onOpenMore={(e) => setActiveMoreEmp(e)}
            onOpenTimeline={(e) => setActiveTimelineEmp(e)}
          />
        ))}
      </div>

      {/* NATIVE iOS ACTION SHEET: LESSON */}
      {activeLessonEmp && (
        <NativeActionSheet onClose={() => setActiveLessonEmp(null)}>
          <div className="px-4 py-3 text-center border-b border-[#E5E5EA]">
            <div className="text-[13px] font-semibold text-[#8E8E93] uppercase tracking-wider">
              Lesson Duration
            </div>
            <div className="text-[13px] text-[#8E8E93] mt-0.5">
              Select expected lesson duration for {activeLessonEmp.name}
            </div>
          </div>
          {[30, 45, 60, 120].map((m) => (
            <button
              key={m}
              onClick={() => {
                handleOptimisticAction(activeLessonEmp, 'lesson_start', {
                  expectedDurationMin: m,
                });
                setActiveLessonEmp(null);
              }}
              className="w-full py-3.5 text-center text-[20px] text-[#007AFF] font-normal active:bg-[#E5E5EA] border-b border-[#E5E5EA]"
            >
              {m} minutes
            </button>
          ))}
          <button
            onClick={() => {
              const custom = prompt('Enter custom duration in minutes:', '85');
              const num = parseInt(custom, 10);
              if (num && num > 0) {
                handleOptimisticAction(activeLessonEmp, 'lesson_start', {
                  expectedDurationMin: num,
                });
                setActiveLessonEmp(null);
              }
            }}
            className="w-full py-3.5 text-center text-[20px] text-[#007AFF] font-normal active:bg-[#E5E5EA]"
          >
            Custom…
          </button>
        </NativeActionSheet>
      )}

      {/* MODAL DIALOG: RECORD EARLY LEAVE TYPE */}
      {earlyLeaveSelectEmp && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setEarlyLeaveSelectEmp(null);
            setSelectedLeaveType(null);
          }}
        >
          <div
            className="w-full max-w-sm bg-white rounded-[20px] p-5 shadow-2xl border border-[#E5E5EA]/80"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4">
              <h3 className="text-[18px] font-bold tracking-tight text-black">
                Record Early Leave
              </h3>
              <p className="text-[13px] text-[#8E8E93] mt-0.5">
                Select how {earlyLeaveSelectEmp.name}&apos;s early leave should be recorded.
              </p>
            </div>

            <div className="space-y-2.5 mb-5">
              {[
                {
                  id: 'lieu',
                  title: 'Lieu Leave',
                  description:
                    "Deduct the early leave duration from the employee's available/accrued lieu balance.",
                },
                {
                  id: 'unpaid',
                  title: 'Unpaid Leave',
                  description: 'Record the early leave duration as unpaid time.',
                },
              ].map((opt) => {
                const isSelected = selectedLeaveType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      fx.tap();
                      setSelectedLeaveType(opt.id);
                    }}
                    className={`w-full text-left p-3.5 rounded-[14px] border transition-all duration-150 ${
                      isSelected
                        ? 'border-[#007AFF] bg-[#007AFF]/[0.06] shadow-[0_0_0_1px_rgba(0,122,255,0.2)]'
                        : 'border-[#E5E5EA] bg-[#F9F9FB] hover:bg-[#F2F2F7] hover:border-[#D1D1D6]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[15px] font-semibold ${
                          isSelected ? 'text-[#007AFF]' : 'text-black'
                        }`}
                      >
                        {opt.title}
                      </span>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                          isSelected
                            ? 'border-[#007AFF] bg-[#007AFF] text-white'
                            : 'border-[#C7C7CC] bg-white'
                        }`}
                      >
                        {isSelected && <Check size={12} strokeWidth={3} />}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#8E8E93] mt-1 leading-snug">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  fx.tap();
                  setEarlyLeaveSelectEmp(null);
                  setSelectedLeaveType(null);
                }}
                className="flex-1 py-2.5 bg-[#F2F2F7] text-[#8E8E93] rounded-[12px] text-[15px] font-medium active:bg-[#E5E5EA] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedLeaveType}
                onClick={() => {
                  if (!selectedLeaveType) return;
                  fx.tap();
                  const emp = earlyLeaveSelectEmp;
                  setEarlyLeaveSelectEmp(null);
                  setActiveEarlyLeaveEmp(emp);
                }}
                className={`flex-1 py-2.5 rounded-[12px] text-[15px] font-semibold transition-all ${
                  selectedLeaveType
                    ? 'bg-[#007AFF] text-white active:opacity-85'
                    : 'bg-[#E5E5EA] text-[#AEAEB2] cursor-not-allowed'
                }`}
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NATIVE iOS ACTION SHEET: EARLY LEAVE */}
      {activeEarlyLeaveEmp && (
        <NativeActionSheet
          onClose={() => {
            setActiveEarlyLeaveEmp(null);
            setSelectedLeaveType(null);
          }}
        >
          <div className="px-4 py-3 text-center border-b border-[#E5E5EA]">
            <div className="text-[13px] font-semibold text-[#FF3B30] uppercase tracking-wider">
              Early Leave — {selectedLeaveType === 'lieu' ? 'Lieu Leave' : 'Unpaid Leave'}
            </div>
            <div className="text-[13px] text-[#8E8E93] mt-0.5">
              {activeEarlyLeaveEmp.name} will be marked as left early at{' '}
              {fmtTime(new Date())}.
            </div>
          </div>
          <button
            onClick={() => {
              handleOptimisticAction(activeEarlyLeaveEmp, 'early_leave', {
                reason:
                  selectedLeaveType === 'lieu'
                    ? 'Early Leave / Lieu'
                    : 'Early Leave / Unpaid',
              });
              setActiveEarlyLeaveEmp(null);
              setSelectedLeaveType(null);
            }}
            className="w-full py-3.5 text-center text-[20px] text-[#FF3B30] font-semibold active:bg-[#E5E5EA]"
          >
            Confirm Early Leave
          </button>
        </NativeActionSheet>
      )}

      {/* NATIVE iOS ACTION SHEET: MORE */}
      {activeMoreEmp && (
        <NativeActionSheet onClose={() => setActiveMoreEmp(null)}>
          <div className="px-4 py-3 text-center border-b border-[#E5E5EA]">
            <div className="text-[13px] font-semibold text-[#8E8E93] uppercase tracking-wider">
              {activeMoreEmp.name}
            </div>
            <div className="text-[13px] text-[#8E8E93] mt-0.5">Supervisor Operations</div>
          </div>

          {activeMoreEmp.state === 'WORKING' && (
            <>
              <button
                onClick={() => {
                  const emp = activeMoreEmp;
                  setActiveMoreEmp(null);
                  handleOptimisticAction(emp, 'logout');
                }}
                className="w-full py-3.5 text-center text-[20px] text-black font-normal active:bg-[#E5E5EA] border-b border-[#E5E5EA]"
              >
                Log Out
              </button>
              <button
                onClick={() => {
                  const emp = activeMoreEmp;
                  setActiveMoreEmp(null);
                  setSelectedLeaveType(null);
                  setEarlyLeaveSelectEmp(emp);
                }}
                className="w-full py-3.5 text-center text-[20px] text-[#FF3B30] font-normal active:bg-[#E5E5EA] border-b border-[#E5E5EA]"
              >
                Record Early Leave
              </button>
              <button
                onClick={() => {
                  const emp = activeMoreEmp;
                  setActiveMoreEmp(null);
                  handleOptimisticAction(emp, 'login_undo');
                }}
                className="w-full py-3.5 text-center text-[20px] text-[#FF9500] font-normal active:bg-[#E5E5EA] border-b border-[#E5E5EA]"
              >
                Undo Login
              </button>
            </>
          )}

          <button
            onClick={() => {
              const emp = activeMoreEmp;
              setActiveMoreEmp(null);
              setActiveTimelineEmp(emp);
            }}
            className="w-full py-3.5 text-center text-[20px] text-[#007AFF] font-normal active:bg-[#E5E5EA]"
          >
            View Event History
          </button>
        </NativeActionSheet>
      )}

      {/* TIMELINE SHEET */}
      {activeTimelineEmp && (
        <TimelineSheet
          emp={activeTimelineEmp}
          onClose={() => setActiveTimelineEmp(null)}
        />
      )}
    </div>
  );
}

// Native iOS UIActionSheet wrapper
function NativeActionSheet({ children, onClose }) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm flex flex-col gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-white/95 backdrop-blur-xl rounded-[14px] overflow-hidden shadow-lg">
          {children}
        </div>
        <button
          onClick={onClose}
          className="w-full py-3.5 bg-white rounded-[14px] text-center text-[20px] font-semibold text-[#007AFF] active:bg-[#E5E5EA] shadow-sm"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function TimelineSheet({ emp, onClose }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await api(`/operations/events?employeeId=${emp.id}&date=${todayStr()}`);
        setEvents(res.events || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
  }, [emp.id]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-t-[20px] p-5 max-h-[80vh] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 bg-[#D1D1D6] rounded-full mx-auto mb-3" />
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E5EA]">
          <h2 className="text-[17px] font-bold text-black">{emp.name} — History</h2>
          <button onClick={onClose} className="text-[#007AFF] font-semibold text-[16px]">
            Done
          </button>
        </div>

        <div className="overflow-y-auto flex-1 divide-y divide-[#E5E5EA] py-2">
          {loading && <div className="text-center text-[#8E8E93] py-6">Loading…</div>}
          {!loading && events.length === 0 && (
            <div className="text-center text-[#8E8E93] py-6 text-[14px]">
              No events recorded today.
            </div>
          )}
          {events.map((ev, i) => (
            <div key={ev.id || i} className="py-2.5 flex items-center justify-between">
              <div>
                <div
                  className={`text-[15px] ${
                    ev.eventType.includes('UNDO')
                      ? 'text-[#FF9500] font-semibold'
                      : 'text-black font-medium'
                  }`}
                >
                  {ev.eventType}
                </div>
                {ev.payload?.expectedDurationMin && (
                  <div className="text-[12px] text-[#8E8E93]">
                    Expected: {ev.payload.expectedDurationMin}m
                  </div>
                )}
                {ev.payload?.reason && (
                  <div className="text-[12px] text-[#8E8E93]">{ev.payload.reason}</div>
                )}
              </div>
              <div className="text-[13px] font-mono text-[#8E8E93]">
                {fmtTime(ev.timestamp)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// TAB 2: ROSTER SCHEDULING (PRESERVED)
// ============================================================================
function RosterTab({ areaId }) {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [calendar, setCalendar] = useState({});
  const [selectedDate, setSelectedDate] = useState(null);

  const monthStr = `${month.y}-${String(month.m + 1).padStart(2, '0')}`;

  const loadCalendar = async () => {
    if (!areaId) return;
    try {
      const { dates } = await api(`/rosters/calendar?areaId=${areaId}&month=${monthStr}`);
      const map = {};
      (dates || []).forEach((d) => (map[d.date] = d.count));
      setCalendar(map);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadCalendar();
  }, [areaId, monthStr]);

  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate();
  const firstDay = new Date(month.y, month.m, 1).getDay();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const dateKey = (d) =>
    `${month.y}-${String(month.m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const todayKey = todayStr();

  const shiftMonth = (delta) => {
    let y = month.y,
      m = month.m + delta;
    if (m < 0) {
      m = 11;
      y--;
    }
    if (m > 11) {
      m = 0;
      y++;
    }
    setMonth({ y, m });
  };

  return (
    <div className="pb-28">
      <div className="px-5 pt-4 pb-1 flex items-center justify-between">
        <div>
          <span className="text-[13px] font-semibold uppercase tracking-wider text-[#8E8E93]">
            Monthly Schedule
          </span>
          <h1 className="text-[34px] font-bold tracking-tight text-black mt-0.5">
            Roster
          </h1>
        </div>
      </div>

      <div className="px-5 mt-2 flex items-center justify-between">
        <button onClick={() => shiftMonth(-1)} className="p-1 text-[#007AFF]">
          <ChevronLeft size={24} />
        </button>
        <div className="text-[17px] font-bold text-black">
          {new Date(month.y, month.m).toLocaleDateString([], {
            month: 'long',
            year: 'numeric',
          })}
        </div>
        <button onClick={() => shiftMonth(1)} className="p-1 text-[#007AFF]">
          <ChevronRight size={24} />
        </button>
      </div>

      <div className="mx-4 mt-3 bg-white rounded-[16px] p-4 border border-[#E5E5EA]/70">
        <div className="grid grid-cols-7 text-center text-[12px] font-semibold text-[#8E8E93] mb-3">
          {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((d, i) => {
            if (!d) return <div key={i} />;
            const key = dateKey(d);
            const count = calendar[key] || 0;
            const hasRoster = count > 0;
            const isToday = key === todayKey;

            return (
              <button
                key={i}
                onClick={() => setSelectedDate(key)}
                className={`aspect-square rounded-[10px] flex flex-col items-center justify-center transition active:scale-95 ${
                  isToday
                    ? 'ring-2 ring-[#007AFF]'
                    : ''
                } ${
                  hasRoster
                    ? 'bg-[#34C759]/15 text-[#34C759]'
                    : 'bg-[#F2F2F7] text-black'
                }`}
              >
                <span className="text-[15px] font-semibold">{d}</span>
                {hasRoster && <span className="text-[10px] font-bold">{count}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {selectedDate && (
        <RosterAssignmentSheet
          date={selectedDate}
          areaId={areaId}
          onClose={() => {
            setSelectedDate(null);
            loadCalendar();
          }}
        />
      )}
    </div>
  );
}

function RosterAssignmentSheet({ date, areaId, onClose }) {
  const [allEmps, setAllEmps] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [empRes, rosRes] = await Promise.all([
          api('/employees'),
          api(`/rosters?areaId=${areaId}&date=${date}`),
        ]);
        setAllEmps(empRes.employees || []);
        setSelected(new Set((rosRes.roster?.employees || []).map((e) => e.id)));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
  }, [date, areaId]);

  const toggle = (id) => {
    fx.tap();
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const save = async () => {
    if (loading) return;
    setSaving(true);
    fx.tap();
    try {
      await api('/rosters', {
        method: 'POST',
        body: { areaId, date, employeeIds: Array.from(selected) },
      });
      fx.success();
      onClose();
    } catch (e) {
      alert(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-t-[20px] max-h-[85vh] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 bg-[#D1D1D6] rounded-full mx-auto mt-3 shrink-0" />
        <div className="px-5 py-3 flex items-center justify-between border-b border-[#E5E5EA] shrink-0">
          <button onClick={onClose} className="text-[17px] text-[#007AFF]">
            Cancel
          </button>
          <div className="text-[17px] font-bold text-black">{fmtDateHeading(date)}</div>
          <button
            onClick={save}
            disabled={saving || loading}
            className="text-[17px] font-bold text-[#007AFF] disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>

        <div className="overflow-y-auto flex-1 divide-y divide-[#E5E5EA]">
          {loading && <div className="p-8 text-center text-[#8E8E93]">Loading roster…</div>}
          {allEmps.map((e) => {
            const isSel = selected.has(e.id);
            return (
              <div
                key={e.id}
                onClick={() => toggle(e.id)}
                className="px-5 py-3.5 flex items-center justify-between active:bg-[#F2F2F7] cursor-pointer"
              >
                <div>
                  <div className="text-[16px] font-medium text-black">{e.name}</div>
                  <div className="text-[13px] text-[#8E8E93]">@{e.username}</div>
                </div>
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center ${
                    isSel ? 'bg-[#007AFF] text-white' : 'border border-[#C7C7CC]'
                  }`}
                >
                  {isSel && <Check size={16} strokeWidth={3} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// TAB 3: HISTORY & EXCEL EXPORT
// ============================================================================
function HistoryTab({ areaId }) {
  const [date, setDate] = useState(todayStr());
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await api(`/history?areaId=${areaId}&date=${date}`);
        setRecords(res.records || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    })();
  }, [areaId, date]);

  const exportExcel = async () => {
    fx.tap();
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'United Lobby Hub (LHR)';
      wb.subject = 'Daily Workforce Operations Report';
      wb.title = `Operations Report - ${date}`;
      wb.created = new Date();

      const ws = wb.addWorksheet('Daily Operations', {
        properties: { tabColor: { argb: 'FF172B4D' } },
        views: [
          { state: 'frozen', ySplit: 8, showGridLines: false, zoomScale: 85 },
        ],
        pageSetup: {
          paperSize: 9,
          orientation: 'landscape',
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          horizontalCentered: true,
          margins: {
            left: 0.25,
            right: 0.25,
            top: 0.5,
            bottom: 0.5,
            header: 0.2,
            footer: 0.2,
          },
        },
      });

      const C = {
        navy: 'FF172B4D',
        navyLight: 'FF263F63',
        blue: 'FF356AC3',
        background: 'FFF4F7FB',
        white: 'FFFFFFFF',
        text: 'FF263445',
        muted: 'FF718096',
        border: 'FFE2E8F0',
        green: 'FF16804A',
        greenBg: 'FFE8F5ED',
        red: 'FFC2413B',
        redBg: 'FFFCEBEA',
        amber: 'FFB7791F',
        amberBg: 'FFFFF5DF',
        purple: 'FF8052A0',
        purpleBg: 'FFF3EAF8',
        grey: 'FF64748B',
        greyBg: 'FFF1F4F8',
      };

      const totalCols = 17;

      const widths = [
        25, 16, 16, 16, 19, 23,
        15, 17, 17, 17, 13, 17,
        12, 18, 13, 18, 13,
      ];
      ws.columns = widths.map((width) => ({ width }));

      // Title banner (rows 1-3)
      for (let r = 1; r <= 3; r++) {
        for (let c = 1; c <= totalCols; c++) {
          ws.getCell(r, c).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: C.navy },
          };
        }
      }

      ws.getRow(1).height = 27;
      ws.getRow(2).height = 27;
      ws.getRow(3).height = 23;

      ws.mergeCells('A1:B3');
      ws.mergeCells('C1:Q2');
      ws.mergeCells('C3:Q3');

      const title = ws.getCell('C1');
      title.value = 'UNITED LOBBY HUB';
      title.font = {
        name: 'Aptos Display',
        size: 22,
        bold: true,
        color: { argb: C.white },
      };
      title.alignment = { vertical: 'middle', horizontal: 'left' };

      const subtitle = ws.getCell('C3');
      subtitle.value = `LHR  |  DAILY OPERATIONS REPORT  |  ${date}`;
      subtitle.font = {
        name: 'Aptos',
        size: 10,
        color: { argb: 'FFD6E1EF' },
      };
      subtitle.alignment = { vertical: 'middle', horizontal: 'left' };

      try {
        const response = await fetch('/united-logo.png');
        if (response.ok) {
          const logoBuffer = await response.arrayBuffer();
          const logoId = wb.addImage({ buffer: logoBuffer, extension: 'png' });
          ws.addImage(logoId, {
            tl: { col: 0.22, row: 0.22 },
            ext: { width: 55, height: 55 },
          });
        }
      } catch {
        // Export continues without logo.
      }

      // Executive summary KPI cards (rows 5-6)
      ws.getRow(4).height = 12;

      const summary = [
        { label: 'TOTAL STAFF', value: records.length, color: C.navy },
        { label: 'WORKING', value: records.filter((r) => r.state === 'WORKING').length, color: C.green },
        { label: 'LEFT EARLY', value: records.filter((r) => r.state === 'LEFT_EARLY').length, color: C.red },
        {
          label: 'CORRECTIONS',
          value: records.reduce((sum, r) => sum + (r.totals?.correctionCount || 0), 0),
          color: C.amber,
        },
      ];

      const groups = [
        [1, 4],
        [5, 8],
        [9, 12],
        [13, 17],
      ];

      summary.forEach((item, i) => {
        const [start, end] = groups[i];
        ws.mergeCells(5, start, 5, end);
        ws.mergeCells(6, start, 6, end);

        const labelCell = ws.getCell(5, start);
        const valueCell = ws.getCell(6, start);

        [labelCell, valueCell].forEach((cell) => {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: C.background },
          };
          cell.border = {
            top: { style: 'thin', color: { argb: C.border } },
            bottom: { style: 'thin', color: { argb: C.border } },
            left: { style: 'thin', color: { argb: C.border } },
            right: { style: 'thin', color: { argb: C.border } },
          };
        });

        labelCell.value = item.label;
        labelCell.font = { name: 'Aptos', size: 9, bold: true, color: { argb: C.muted } };
        labelCell.alignment = { horizontal: 'center', vertical: 'middle' };

        valueCell.value = item.value;
        valueCell.font = { name: 'Aptos Display', size: 21, bold: true, color: { argb: item.color } };
        valueCell.alignment = { horizontal: 'center', vertical: 'middle' };
      });

      ws.getRow(5).height = 21;
      ws.getRow(6).height = 34;
      ws.getRow(7).height = 14;

      // Attendance table header (row 8)
      const headers = [
        'Employee',
        'Username',
        'Designation',
        'Shift',
        'Status',
        'Leave Type',
        'Login Time',
        'Logout / Left',
        'Working Time',
        'Lunch Duration',
        'Lunch Count',
        'Tea Duration',
        'Tea Count',
        'Lesson Duration',
        'Lesson Count',
        'Total Away Time',
        'Corrections',
      ];

      const headerRow = ws.addRow(headers);
      headerRow.height = 32;
      headerRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: C.navyLight },
        };
        cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: C.white } };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = { bottom: { style: 'medium', color: { argb: C.blue } } };
      });

      // Employee records
      records.forEach((r, idx) => {
        const leaveType =
          r.state === 'LEFT_EARLY'
            ? (r.earlyLeaveReason || 'Early Leave')
            : '-';

        const status = (r.state || '')
          .replaceAll('_', ' ')
          .toLowerCase()
          .replace(/\b\w/g, (c) => c.toUpperCase());

        const row = ws.addRow([
          r.name || '-',
          r.username || '-',
          r.designation || 'CSR',
          r.shift || 'Standard',
          status,
          leaveType,
          r.loginTime ? fmtTime(r.loginTime) : '-',
          r.logoutTime
            ? fmtTime(r.logoutTime)
            : r.earlyLeaveTime
              ? fmtTime(r.earlyLeaveTime)
              : '-',
          fmtDuration(r.totals?.workingSec),
          fmtDuration(r.totals?.lunchSec),
          r.lunchRecords?.length || 0,
          fmtDuration(r.totals?.teaSec),
          r.teaRecords?.length || 0,
          fmtDuration(r.totals?.lessonSec),
          r.lessonRecords?.length || 0,
          fmtDuration(r.totals?.awaySec),
          r.totals?.correctionCount || 0,
        ]);

        row.height = 29;
        const bg = idx % 2 === 0 ? C.white : 'FFF7F9FC';

        row.eachCell((cell, col) => {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: bg },
          };
          cell.font = { name: 'Aptos', size: 10, color: { argb: C.text } };
          cell.alignment = { vertical: 'middle', horizontal: col <= 4 ? 'left' : 'center' };
          cell.border = { bottom: { style: 'hair', color: { argb: C.border } } };
        });

        row.getCell(1).font = { name: 'Aptos', size: 10, bold: true, color: { argb: C.navy } };

        const statusStyles = {
          WORKING: [C.green, C.greenBg],
          LEFT_EARLY: [C.red, C.redBg],
          LOGGED_OUT: [C.grey, C.greyBg],
          NOT_LOGGED_IN: [C.grey, C.greyBg],
          LUNCH: [C.amber, C.amberBg],
          TEA: [C.amber, C.amberBg],
          LESSON: [C.purple, C.purpleBg],
        };
        const [statusColor, statusBg] = statusStyles[r.state] || [C.grey, C.greyBg];

        row.getCell(5).font = { name: 'Aptos', size: 9, bold: true, color: { argb: statusColor } };
        row.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusBg } };

        if (leaveType !== '-') {
          row.getCell(6).font = { name: 'Aptos', size: 9, bold: true, color: { argb: C.amber } };
          row.getCell(6).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.amberBg } };
        }

        if ((r.totals?.correctionCount || 0) > 0) {
          row.getCell(17).font = { name: 'Aptos', size: 10, bold: true, color: { argb: C.amber } };
        }
      });

      const lastRow = ws.rowCount;
      ws.autoFilter = { from: 'A8', to: `Q${Math.max(8, lastRow)}` };

      // Footer
      const footerRow = lastRow + 2;
      ws.mergeCells(`A${footerRow}:Q${footerRow}`);
      const footer = ws.getCell(`A${footerRow}`);
      footer.value = `UNITED LOBBY HUB (LHR)  |  CONFIDENTIAL — INTERNAL OPERATIONS REPORT  |  Generated ${new Date().toLocaleString()}`;
      footer.font = { name: 'Aptos', size: 9, italic: true, color: { argb: C.muted } };
      footer.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(footerRow).height = 25;

      ws.pageSetup.printArea = `A1:Q${footerRow}`;
      ws.headerFooter.oddFooter = '&CUnited Lobby Hub (LHR) | Page &P of &N';

      const buffer = await wb.xlsx.writeBuffer();
      saveAs(
        new Blob([buffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        `United-Lobby-Hub-Operations-${date}.xlsx`
      );
      fx.success();
    } catch (e) {
      console.error('Excel export failed:', e);
      alert('Could not generate report: ' + e.message);
    }
  };

  return (
    <div className="pb-28">
      <div className="px-5 pt-4 pb-1">
        <span className="text-[13px] font-semibold uppercase tracking-wider text-[#8E8E93]">
          Records & Reports
        </span>
        <h1 className="text-[34px] font-bold tracking-tight text-black mt-0.5">
          History
        </h1>
      </div>

      <div className="mx-4 mt-3 bg-white rounded-[14px] p-3 border border-[#E5E5EA] flex items-center justify-between">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="bg-transparent text-[16px] font-semibold text-black outline-none"
        />
        <button
          onClick={exportExcel}
          disabled={records.length === 0}
          className="px-3.5 py-1.5 bg-[#007AFF] text-white rounded-[8px] text-[14px] font-semibold active:opacity-85 disabled:opacity-50"
        >
          Export
        </button>
      </div>

      <div className="mx-4 mt-4 bg-white rounded-[16px] border border-[#E5E5EA] divide-y divide-[#E5E5EA] overflow-hidden">
        {loading && <div className="p-8 text-center text-[#8E8E93]">Loading…</div>}
        {!loading && records.length === 0 && (
          <div className="p-8 text-center text-[#8E8E93] text-[14px]">
            No records found for this date.
          </div>
        )}
        {records.map((r, idx) => (
          <div key={idx} className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center font-display text-[12px] font-bold ${getAvatarTone(
                  r.state
                )}`}
              >
                {getInitials(r.name)}
              </div>
              <div className="min-w-0">
                <div className="font-display text-[16px] font-semibold text-[#1D1D1F] truncate">
                  {r.name}
                </div>
                <div className="text-[12px] text-[#8E8E93] mt-0.5 tabular-nums truncate">
                  Work: {fmtDuration(r.totals?.workingSec)} · Lunch: {fmtDuration(r.totals?.lunchSec)} · Tea: {fmtDuration(r.totals?.teaSec)}
                </div>
              </div>
            </div>
            <span className="font-rounded text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F2F2F7] text-[#1D1D1F] shrink-0">
              {r.state}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// TAB 4: SETTINGS (AREAS, EMPLOYEES DIRECTORY, PREFERENCES)
// ============================================================================
function SettingsTab({ user, onLogout, refreshArea }) {
  const [settings, setSettings] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [areas, setAreas] = useState([]);
  const [showAddEmp, setShowAddEmp] = useState(false);
  const [hap, setHap] = useState(true);
  const [snd, setSnd] = useState(true);

  useEffect(() => {
    setHap(getHaptics());
    setSnd(getSounds());
    (async () => {
      try {
        const [s, e, a] = await Promise.all([
          api('/settings'),
          api('/employees'),
          api('/areas'),
        ]);
        setSettings(s.settings);
        setEmployees(e.employees || []);
        setAreas(a.areas || []);
      } catch (err) {
        console.error(err);
      }
    })();
  }, []);

  const switchArea = async (id) => {
    fx.tap();
    setSettings({ ...settings, currentAreaId: id });
    await api('/settings', { method: 'PATCH', body: { currentAreaId: id } });
    refreshArea();
  };

  return (
    <div className="pb-28">
      <div className="px-5 pt-4 pb-1">
        <span className="text-[13px] font-semibold uppercase tracking-wider text-[#8E8E93]">
          System
        </span>
        <h1 className="text-[34px] font-bold tracking-tight text-black mt-0.5">
          Settings
        </h1>
      </div>

      {/* Areas Section */}
      <div className="mt-4 px-5 text-[13px] font-medium uppercase tracking-wider text-[#8E8E93]">
        Work Areas
      </div>
      <div className="mx-4 mt-1.5 bg-white rounded-[14px] border border-[#E5E5EA] divide-y divide-[#E5E5EA] overflow-hidden">
        {areas.map((a) => (
          <div
            key={a.id}
            onClick={() => switchArea(a.id)}
            className="px-4 py-3.5 flex items-center justify-between active:bg-[#F2F2F7] cursor-pointer"
          >
            <span className="text-[16px] text-black font-medium">{a.name}</span>
            {settings?.currentAreaId === a.id && (
              <Check size={18} className="text-[#007AFF] font-bold" />
            )}
          </div>
        ))}
      </div>

      {/* Employee Directory Section */}
      <div className="mt-5 px-5 text-[13px] font-medium uppercase tracking-wider text-[#8E8E93]">
        Employees ({employees.length})
      </div>
      <div className="mx-4 mt-1.5 bg-white rounded-[14px] border border-[#E5E5EA] divide-y divide-[#E5E5EA] overflow-hidden">
        {employees.map((e) => (
          <div key={e.id} className="px-4 py-3 flex items-center justify-between">
            <div>
              <div className="text-[16px] font-medium text-black">{e.name}</div>
              <div className="text-[13px] text-[#8E8E93]">@{e.username}</div>
            </div>
          </div>
        ))}
        <button
          onClick={() => setShowAddEmp(true)}
          className="w-full px-4 py-3.5 text-left text-[16px] font-semibold text-[#007AFF] active:bg-[#F2F2F7]"
        >
          + Add Employee
        </button>
      </div>

      {/* Preferences Section */}
      <div className="mt-5 px-5 text-[13px] font-medium uppercase tracking-wider text-[#8E8E93]">
        Preferences
      </div>
      <div className="mx-4 mt-1.5 bg-white rounded-[14px] border border-[#E5E5EA] divide-y divide-[#E5E5EA] overflow-hidden">
        <div className="px-4 py-3.5 flex items-center justify-between">
          <span className="text-[16px] text-black">Haptic Feedback</span>
          <Switch
            size="sm"
            checked={hap}
            onChange={(val) => {
              setHap(val);
              setHaptics(val);
              if (val) fx.success();
            }}
          />
        </div>
        <div className="px-4 py-3.5 flex items-center justify-between">
          <span className="text-[16px] text-black">Sound Effects</span>
          <Switch
            size="sm"
            checked={snd}
            onChange={(val) => {
              setSnd(val);
              setSounds(val);
              if (val) fx.success();
            }}
          />
        </div>
        <div className="px-4 py-3.5 flex items-center justify-between">
          <div>
            <div className="text-[16px] text-black">Notifications</div>
            <div className="text-[12px] text-[#8E8E93]">
              {typeof Notification === 'undefined'
                ? 'Requires iPhone Home Screen PWA'
                : Notification.permission === 'granted'
                ? 'Overtime alerts enabled'
                : Notification.permission === 'denied'
                ? 'Blocked in iOS Settings'
                : 'Tap to enable overtime alerts'}
            </div>
          </div>
          <Switch
            size="sm"
            checked={typeof Notification !== 'undefined' && Notification.permission === 'granted'}
            disabled={typeof Notification === 'undefined' || Notification.permission === 'denied'}
            onChange={async (val) => {
              if (!val || typeof Notification === 'undefined') return;
              try {
                const perm = await Notification.requestPermission();
                if (perm === 'granted') fx.success();
              } catch {}
            }}
          />
        </div>
      </div>

      {/* Sign Out */}
      <div className="mx-4 mt-6">
        <button
          onClick={onLogout}
          className="w-full py-3.5 bg-white text-[#FF3B30] rounded-[14px] border border-[#E5E5EA] text-[16px] font-semibold active:bg-[#F2F2F7]"
        >
          Sign Out (@{user.username})
        </button>
      </div>

      {/* App Branding */}
      <div className="mt-8 mb-4 flex flex-col items-center justify-center gap-2">
        <img
          src="/united-logo.png"
          alt="United Lobby Hub (LHR)"
          className="w-10 h-10 rounded-xl shadow-xs object-cover"
        />
        <div className="text-[13px] font-medium text-[#8E8E93]">United Lobby Hub (LHR)</div>
      </div>

      {showAddEmp && (
        <AddEmployeeModal
          onClose={() => setShowAddEmp(false)}
          onAdded={async () => {
            const e = await api('/employees');
            setEmployees(e.employees || []);
          }}
        />
      )}
    </div>
  );
}

function AddEmployeeModal({ onClose, onAdded }) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');

  const submit = async () => {
    if (!name.trim() || !username.trim()) {
      alert('Name and username required');
      return;
    }
    try {
      await api('/employees', { method: 'POST', body: { name, username } });
      onAdded();
      onClose();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xs bg-white rounded-[16px] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-[18px] font-bold text-black mb-3">Add Employee</h3>
        <input
          type="text"
          placeholder="Full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full p-2.5 bg-[#F2F2F7] rounded-[10px] text-[15px] outline-none mb-2"
        />
        <input
          type="text"
          placeholder="Username / Code"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="w-full p-2.5 bg-[#F2F2F7] rounded-[10px] text-[15px] outline-none mb-4"
        />
        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 bg-[#F2F2F7] text-[#8E8E93] rounded-[10px] text-[15px] font-medium"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            className="flex-1 py-2.5 bg-[#007AFF] text-white rounded-[10px] text-[15px] font-semibold"
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MAIN SUPERVISOR ROOT & NATIVE APPLE BOTTOM TAB BAR
// ============================================================================
export default function Supervisor({ user, onLogout }) {
  const [tab, setTab] = useState('today');
  const [currentAreaId, setCurrentAreaId] = useState(null);
  const [areas, setAreas] = useState([]);

  const refreshArea = async () => {
    try {
      const [s, a] = await Promise.all([api('/settings'), api('/areas')]);
      setAreas(a.areas || []);
      setCurrentAreaId(s.settings?.currentAreaId || (a.areas[0]?.id ?? null));
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    refreshArea();
  }, []);

  const navItems = [
    { id: 'today', label: 'Today', icon: Clock3 },
    { id: 'roster', label: 'Roster', icon: CalendarDays },
    { id: 'history', label: 'History', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#F2F2F7] flex justify-center">
      <div className="w-full max-w-[440px] min-h-screen bg-[#F2F2F7] relative flex flex-col">
        <main className="flex-1 overflow-x-hidden">
          {tab === 'today' && (
            <TodayTab
              currentAreaId={currentAreaId}
              areas={areas}
              onSwitchArea={(id) => setCurrentAreaId(id)}
            />
          )}
          {tab === 'roster' && <RosterTab areaId={currentAreaId} />}
          {tab === 'history' && <HistoryTab areaId={currentAreaId} />}
          {tab === 'settings' && (
            <SettingsTab
              user={user}
              onLogout={onLogout}
              refreshArea={refreshArea}
            />
          )}
        </main>

        {/* LIQUID GLASS FLOATING NAVIGATION DOCK */}
        <nav
          className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[408px] z-40 select-none"
          style={{
            bottom: 'max(env(safe-area-inset-bottom, 16px), 16px)',
          }}
        >
          <GlassTabs
            aria-label="Primary navigation"
            value={tab}
            onValueChange={(next) => {
              fx.tap();
              setTab(next);
            }}
            size="lg"
            className="w-full bg-white/70 backdrop-blur-2xl shadow-[0_20px_45px_-12px_rgba(0,0,0,0.14),0_8px_18px_-4px_rgba(0,0,0,0.08)] border border-white/80 p-1.5 [&_[role=radio]]:flex-1 [&_[role=radio]]:flex-col [&_[role=radio]]:h-14 [&_[role=radio]]:gap-0.5 [&_[role=radio]]:text-[11px]"
            highlightClassName="bg-white shadow-sm"
            options={navItems.map((item) => {
              const Icon = item.icon;
              return {
                value: item.id,
                label: item.label,
                icon: <Icon size={22} strokeWidth={1.9} />,
              };
            })}
          />
        </nav>
      </div>
    </div>
  );
}
