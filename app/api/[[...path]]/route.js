import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@/lib/shiftops/db';
import { newToken, getUserFromRequest } from '@/lib/shiftops/auth';
import { todayStr, londonNow } from '@/lib/date';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function json(data, status = 200) {
  return NextResponse.json(data, { status });
}

async function ensureSeed() {
  const db = await getDb();
  const existing = await db.collection('users').findOne({ role: 'supervisor' });
  if (existing) {
    if (!existing.username) {
      await db.collection('users').updateOne(
        { id: existing.id },
        { $set: { username: 'admin' }, $unset: { employeeId: '', password: '' } }
      );
    }
    return { seeded: false };
  }

  const areaId = uuidv4();
  await db.collection('areas').insertOne({ id: areaId, name: 'Lobby', createdAt: new Date() });

  const supervisorId = uuidv4();
  await db.collection('users').insertOne({
    id: supervisorId,
    username: 'admin',
    name: 'Supervisor',
    role: 'supervisor',
    createdAt: new Date(),
  });

  await db.collection('settings').insertOne({
    id: 'global',
    organizationName: 'United Lobby Hub (LHR)',
    supervisorName: 'Supervisor',
    currentAreaId: areaId,
    hapticsEnabled: true,
    soundEffectsEnabled: true,
    defaultLessonDuration: 60,
  });

  return { seeded: true };
}

async function getSettings() {
  const db = await getDb();
  let s = await db.collection('settings').findOne({ id: 'global' });
  if (!s) {
    const area = await db.collection('areas').findOne({});
    s = {
      id: 'global',
      organizationName: 'United Lobby Hub (LHR)',
      supervisorName: 'Supervisor',
      currentAreaId: area?.id || null,
      hapticsEnabled: true,
      soundEffectsEnabled: true,
      defaultLessonDuration: 60,
    };
    await db.collection('settings').insertOne(s);
  }
  return s;
}

// -------------------------------------------------------------
// EVENT SOURCING: Replay daily events to compute state & metrics
// -------------------------------------------------------------
export async function computeDailyState(employeeId, areaId, date) {
  const db = await getDb();
  const events = await db.collection('daily_events')
    .find({ employeeId, date })
    .sort({ timestamp: 1, createdAt: 1 })
    .toArray();

  let state = 'NOT_LOGGED_IN';
  let loginTime = null;
  let logoutTime = null;
  let earlyLeaveTime = null;
  let earlyLeaveReason = null;
  let currentSessionStart = null;
  let currentExpectedDurationMin = null;

  let totalLunchSec = 0;
  let totalTeaSec = 0;
  let totalLessonSec = 0;
  let correctionCount = 0;

  let lunchStart = null;
  let teaStart = null;
  let lessonStart = null;
  let lessonExpectedMin = null;

  const lunchRecords = [];
  const teaRecords = [];
  const lessonRecords = [];

  for (const ev of events) {
    const ts = new Date(ev.timestamp);
    switch (ev.eventType) {
      case 'LOGIN':
        state = 'WORKING';
        loginTime = ts;
        currentSessionStart = ts;
        break;

      case 'LOGIN_UNDO':
        state = 'NOT_LOGGED_IN';
        loginTime = null;
        currentSessionStart = null;
        correctionCount++;
        break;

      case 'LUNCH_START':
        state = 'LUNCH';
        lunchStart = ts;
        currentSessionStart = ts;
        break;

      case 'LUNCH_END':
        state = 'WORKING';
        if (lunchStart) {
          const durSec = Math.max(0, Math.floor((ts.getTime() - lunchStart.getTime()) / 1000));
          totalLunchSec += durSec;
          lunchRecords.push({ startAt: lunchStart, endAt: ts, durationSec: durSec, durationMin: Math.floor(durSec / 60) });
        }
        lunchStart = null;
        currentSessionStart = ts;
        break;

      case 'LUNCH_UNDO':
        state = 'WORKING';
        lunchStart = null;
        currentSessionStart = loginTime || ts;
        correctionCount++;
        break;

      case 'TEA_START':
        state = 'TEA';
        teaStart = ts;
        currentSessionStart = ts;
        break;

      case 'TEA_END':
        state = 'WORKING';
        if (teaStart) {
          const durSec = Math.max(0, Math.floor((ts.getTime() - teaStart.getTime()) / 1000));
          totalTeaSec += durSec;
          teaRecords.push({ startAt: teaStart, endAt: ts, durationSec: durSec, durationMin: Math.floor(durSec / 60) });
        }
        teaStart = null;
        currentSessionStart = ts;
        break;

      case 'TEA_UNDO':
        state = 'WORKING';
        teaStart = null;
        currentSessionStart = loginTime || ts;
        correctionCount++;
        break;

      case 'LESSON_START':
        state = 'LESSON';
        lessonStart = ts;
        lessonExpectedMin = ev.payload?.expectedDurationMin || 60;
        currentExpectedDurationMin = lessonExpectedMin;
        currentSessionStart = ts;
        break;

      case 'LESSON_END':
        state = 'WORKING';
        if (lessonStart) {
          const durSec = Math.max(0, Math.floor((ts.getTime() - lessonStart.getTime()) / 1000));
          totalLessonSec += durSec;
          lessonRecords.push({
            startAt: lessonStart,
            endAt: ts,
            durationSec: durSec,
            durationMin: Math.floor(durSec / 60),
            expectedDurationMin: lessonExpectedMin || 60,
          });
        }
        lessonStart = null;
        lessonExpectedMin = null;
        currentExpectedDurationMin = null;
        currentSessionStart = ts;
        break;

      case 'LESSON_UNDO':
        state = 'WORKING';
        lessonStart = null;
        lessonExpectedMin = null;
        currentExpectedDurationMin = null;
        currentSessionStart = loginTime || ts;
        correctionCount++;
        break;

      case 'EARLY_LEAVE':
        state = 'LEFT_EARLY';
        earlyLeaveTime = ts;
        earlyLeaveReason = ev.payload?.reason || 'Early departure';
        currentSessionStart = ts;
        break;

      case 'EARLY_LEAVE_UNDO':
        state = 'WORKING';
        earlyLeaveTime = null;
        earlyLeaveReason = null;
        currentSessionStart = loginTime || ts;
        correctionCount++;
        break;

      case 'LOGOUT':
        state = 'LOGGED_OUT';
        logoutTime = ts;
        currentSessionStart = ts;
        break;

      case 'LOGOUT_UNDO':
        state = 'WORKING';
        logoutTime = null;
        currentSessionStart = loginTime || ts;
        correctionCount++;
        break;
    }
  }

  // Calculate live working time
  let totalWorkingSec = 0;
  if (loginTime) {
    const endPoint = logoutTime || earlyLeaveTime || new Date();
    const elapsedGrossSec = Math.max(0, Math.floor((endPoint.getTime() - loginTime.getTime()) / 1000));
    let totalAwaySec = totalLunchSec + totalTeaSec + totalLessonSec;
    if (state === 'LUNCH' && lunchStart) {
      totalAwaySec += Math.max(0, Math.floor((endPoint.getTime() - lunchStart.getTime()) / 1000));
    } else if (state === 'TEA' && teaStart) {
      totalAwaySec += Math.max(0, Math.floor((endPoint.getTime() - teaStart.getTime()) / 1000));
    } else if (state === 'LESSON' && lessonStart) {
      totalAwaySec += Math.max(0, Math.floor((endPoint.getTime() - lessonStart.getTime()) / 1000));
    }
    totalWorkingSec = Math.max(0, elapsedGrossSec - totalAwaySec);
  }

  return {
    state,
    loginTime,
    logoutTime,
    earlyLeaveTime,
    earlyLeaveReason,
    currentSessionStart,
    currentExpectedDurationMin,
    totalWorkingSec,
    totalLunchSec,
    totalTeaSec,
    totalLessonSec,
    totalAwaySec: totalLunchSec + totalTeaSec + totalLessonSec,
    correctionCount,
    lunchRecords,
    teaRecords,
    lessonRecords,
    eventsCount: events.length,
    activeLunch: state === 'LUNCH',
    activeTea: state === 'TEA',
    activeLesson: state === 'LESSON',
  };
}

async function handle(request, params, method) {
  await ensureSeed();
  const parts = params.path || [];
  const p0 = parts[0];
  const p1 = parts[1];
  const p2 = parts[2];
  const url = new URL(request.url);
  const q = Object.fromEntries(url.searchParams);
  let body = {};
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
    try { body = await request.json(); } catch { body = {}; }
  }
  const db = await getDb();

  // ---------- PUBLIC ----------
  if (p0 === 'ping' && method === 'GET') return json({ ok: true, ts: Date.now() });

  if (p0 === 'seed' && method === 'POST') {
    const r = await ensureSeed();
    return json(r);
  }

  // ---------- AUTH ----------
  if (p0 === 'auth' && p1 === 'login' && method === 'POST') {
    const { username } = body;
    if (!username) return json({ error: 'Username required' }, 400);

    const cleanUsername = String(username).trim().toLowerCase();
    const user = await db.collection('users').findOne({ username: cleanUsername });

    if (!user) {
      return json({ error: 'User not found' }, 404);
    }

    if (user.role !== 'supervisor') {
      return json({ error: 'United Lobby Hub (LHR) is for supervisors and administrators only. Employees are managed by supervisors.' }, 403);
    }

    const token = newToken();
    await db.collection('sessions').insertOne({
      token,
      userId: user.id,
      createdAt: new Date(),
    });

    return json({
      token,
      user: {
        ...user,
        _id: undefined,
      },
    });
  }

  // Authenticated requests
  const me = await getUserFromRequest(request);
  if (!me) return json({ error: 'Unauthorized' }, 401);
  if (me.role !== 'supervisor') return json({ error: 'Forbidden' }, 403);

  if (p0 === 'auth' && p1 === 'me' && method === 'GET') {
    return json({ user: { ...me, _id: undefined } });
  }

  if (p0 === 'auth' && p1 === 'logout' && method === 'POST') {
    const auth = request.headers.get('authorization');
    const token = auth?.replace(/^Bearer\s+/i, '').trim();
    if (token) await db.collection('sessions').deleteOne({ token });
    return json({ ok: true });
  }

  // ---------- SETTINGS ----------
  if (p0 === 'settings' && method === 'GET') {
    const s = await getSettings();
    return json({ settings: s });
  }
  if (p0 === 'settings' && method === 'PATCH') {
    await db.collection('settings').updateOne({ id: 'global' }, { $set: body }, { upsert: true });
    const s = await getSettings();
    return json({ settings: s });
  }

  // ---------- AREAS ----------
  if (p0 === 'areas' && method === 'GET') {
    const areas = await db.collection('areas').find({}).toArray();
    return json({ areas: areas.map(a => ({ id: a.id, name: a.name })) });
  }
  if (p0 === 'areas' && !p1 && method === 'POST') {
    const id = uuidv4();
    await db.collection('areas').insertOne({ id, name: body.name || 'New Area', createdAt: new Date() });
    return json({ id, name: body.name || 'New Area' });
  }
  if (p0 === 'areas' && p1 && method === 'PATCH') {
    await db.collection('areas').updateOne({ id: p1 }, { $set: { name: body.name } });
    return json({ ok: true });
  }
  if (p0 === 'areas' && p1 && method === 'DELETE') {
    const count = await db.collection('areas').countDocuments({});
    if (count <= 1) return json({ error: 'Cannot delete the last area' }, 400);
    await db.collection('areas').deleteOne({ id: p1 });
    return json({ ok: true });
  }

  // ---------- EMPLOYEES DIRECTORY ----------
  if (p0 === 'employees' && method === 'GET') {
    const emps = await db.collection('users').find({ role: 'employee' }).sort({ name: 1 }).toArray();
    return json({
      employees: emps.map(e => ({
        id: e.id,
        name: e.name,
        username: e.username || '',
        designation: e.designation || 'CSR',
        role: e.role,
        shift: e.shift || 'Standard',
      })),
    });
  }
  if (p0 === 'employees' && !p1 && method === 'POST') {
    const { name, username, shift, designation } = body;
    if (!name || !username) {
      return json({ error: 'Name and Username required' }, 400);
    }
    const cleanUsername = String(username).trim().toLowerCase();
    const existing = await db.collection('users').findOne({ username: cleanUsername });
    if (existing) {
      return json({ error: 'Username already exists' }, 400);
    }
    const id = uuidv4();
    await db.collection('users').insertOne({
      id,
      name: name.trim(),
      username: cleanUsername,
      designation: designation || 'CSR',
      role: 'employee',
      shift: shift || 'Standard',
      createdAt: new Date(),
    });
    return json({ id });
  }
  if (p0 === 'employees' && p1 && method === 'PATCH') {
    const upd = {};
    if (body.name !== undefined) upd.name = body.name.trim();
    if (body.shift !== undefined) upd.shift = body.shift;
    if (body.username !== undefined) {
      if (!body.username) return json({ error: 'Username is required' }, 400);
      const cleanUsername = body.username.trim().toLowerCase();
      const existing = await db.collection('users').findOne({
        username: cleanUsername,
        id: { $ne: p1 },
      });
      if (existing) return json({ error: 'Username already exists' }, 400);
      upd.username = cleanUsername;
    }
    await db.collection('users').updateOne({ id: p1, role: 'employee' }, { $set: upd });
    return json({ ok: true });
  }
  if (p0 === 'employees' && p1 && method === 'DELETE') {
    await db.collection('users').deleteOne({ id: p1, role: 'employee' });
    await db.collection('rosters').updateMany({}, { $pull: { employeeIds: p1 } });
    return json({ ok: true });
  }

  // ---------- ROSTERS ----------
  if (p0 === 'rosters' && p1 === 'calendar' && method === 'GET') {
    const { areaId, month } = q;
    if (!areaId || !month) return json({ error: 'areaId and month required' }, 400);
    const rosters = await db.collection('rosters').find({
      areaId,
      date: { $regex: '^' + month },
    }).toArray();
    return json({
      dates: rosters.map(r => ({ date: r.date, count: (r.employeeIds || []).length })),
    });
  }
  if (p0 === 'rosters' && method === 'GET') {
    const { areaId, date } = q;
    if (!areaId || !date) return json({ error: 'areaId and date required' }, 400);
    const roster = await db.collection('rosters').findOne({ areaId, date });
    if (!roster) return json({ roster: null });
    const emps = await db.collection('users').find({ id: { $in: roster.employeeIds || [] } }).toArray();
    return json({
      roster: {
        id: roster.id,
        areaId,
        date,
        employees: emps.map(e => ({
          id: e.id,
          name: e.name,
          username: e.username,
          role: e.role,
        })),
      },
    });
  }
  if (p0 === 'rosters' && !p1 && method === 'POST') {
    const { areaId, date, employeeIds } = body;
    if (!areaId || !date || !Array.isArray(employeeIds)) return json({ error: 'Invalid roster payload' }, 400);
    const existing = await db.collection('rosters').findOne({ areaId, date });
    if (existing) {
      await db.collection('rosters').updateOne({ id: existing.id }, { $set: { employeeIds } });
      return json({ id: existing.id });
    }
    const id = uuidv4();
    await db.collection('rosters').insertOne({ id, areaId, date, employeeIds, createdAt: new Date() });
    return json({ id });
  }
  if (p0 === 'rosters' && p1 && method === 'DELETE') {
    await db.collection('rosters').deleteOne({ id: p1 });
    return json({ ok: true });
  }

  // ---------- TODAY / DASHBOARD (SUPERVISOR COMMAND CENTER) ----------
  if ((p0 === 'today' || p0 === 'dashboard') && method === 'GET') {
    const settings = await getSettings();
    const areaId = q.areaId || settings.currentAreaId;
    const date = q.date || todayStr();

    if (!areaId) return json({ error: 'No active area selected' }, 400);

    const roster = await db.collection('rosters').findOne({ areaId, date });
    const empIds = roster ? (roster.employeeIds || []) : [];
    const emps = await db.collection('users').find({ id: { $in: empIds } }).toArray();
    const empMap = Object.fromEntries(emps.map(e => [e.id, e]));

    const employeeCards = [];
    for (const eid of empIds) {
      const e = empMap[eid];
      if (!e) continue;
      const st = await computeDailyState(eid, areaId, date);
      employeeCards.push({
        id: e.id,
        name: e.name,
        username: e.username,
        designation: e.designation || 'CSR',
        shift: e.shift || 'Morning Shift',
        state: st.state,
        currentSessionStart: st.currentSessionStart,
        currentExpectedDurationMin: st.currentExpectedDurationMin,
        loginTime: st.loginTime,
        logoutTime: st.logoutTime,
        earlyLeaveTime: st.earlyLeaveTime,
        earlyLeaveReason: st.earlyLeaveReason,
        totals: {
          workingSec: st.totalWorkingSec,
          lunchSec: st.totalLunchSec,
          teaSec: st.totalTeaSec,
          lessonSec: st.totalLessonSec,
          awaySec: st.totalAwaySec,
          correctionCount: st.correctionCount,
        },
        records: {
          lunch: st.lunchRecords,
          tea: st.teaRecords,
          lesson: st.lessonRecords,
        },
      });
    }

    const summary = {
      totalScheduled: employeeCards.length,
      working: employeeCards.filter(c => c.state === 'WORKING').length,
      lunch: employeeCards.filter(c => c.state === 'LUNCH').length,
      tea: employeeCards.filter(c => c.state === 'TEA').length,
      lesson: employeeCards.filter(c => c.state === 'LESSON').length,
      leftEarly: employeeCards.filter(c => c.state === 'LEFT_EARLY').length,
      loggedOut: employeeCards.filter(c => c.state === 'LOGGED_OUT').length,
      notLoggedIn: employeeCards.filter(c => c.state === 'NOT_LOGGED_IN').length,
    };

    const area = await db.collection('areas').findOne({ id: areaId });

    return json({
      areaId,
      areaName: area?.name || 'Area',
      date,
      summary,
      employees: employeeCards,
      serverTime: new Date(),
    });
  }

  // ---------- OPERATIONS: MANUAL SUPERVISOR ACTIONS & ROLLBACK ----------
  if (p0 === 'operations' && p1 === 'action' && method === 'POST') {
    const { employeeId, date = todayStr(), areaId, action, payload = {} } = body;
    if (!employeeId || !action) return json({ error: 'employeeId and action required' }, 400);

    const st = await computeDailyState(employeeId, areaId, date);
    const now = new Date();
    let eventType = null;
    let eventPayload = { ...payload };

    switch (action) {
      case 'login':
        if (st.state !== 'NOT_LOGGED_IN') {
          return json({ error: 'Cannot login from state: ' + st.state }, 400);
        }
        eventType = 'LOGIN';
        break;

      case 'login_undo':
        if (st.state !== 'WORKING') {
          return json({ error: 'Cannot undo login unless employee is in Working state' }, 400);
        }
        eventType = 'LOGIN_UNDO';
        eventPayload.reason = payload.reason || 'Supervisor correction';
        break;

      case 'lunch_start':
        if (st.state !== 'WORKING') {
          return json({ error: 'Cannot start lunch from state: ' + st.state }, 400);
        }
        eventType = 'LUNCH_START';
        break;

      case 'lunch_return':
        if (st.state !== 'LUNCH') {
          return json({ error: 'Employee is not on Lunch' }, 400);
        }
        eventType = 'LUNCH_END';
        break;

      case 'lunch_undo':
        if (st.state !== 'LUNCH') {
          return json({ error: 'Employee is not on Lunch' }, 400);
        }
        eventType = 'LUNCH_UNDO';
        eventPayload.reason = payload.reason || 'Supervisor correction';
        break;

      case 'tea_start':
        if (st.state !== 'WORKING') {
          return json({ error: 'Cannot start tea from state: ' + st.state }, 400);
        }
        eventType = 'TEA_START';
        break;

      case 'tea_return':
        if (st.state !== 'TEA') {
          return json({ error: 'Employee is not on Tea' }, 400);
        }
        eventType = 'TEA_END';
        break;

      case 'tea_undo':
        if (st.state !== 'TEA') {
          return json({ error: 'Employee is not on Tea' }, 400);
        }
        eventType = 'TEA_UNDO';
        eventPayload.reason = payload.reason || 'Supervisor correction';
        break;

      case 'lesson_start':
        if (st.state !== 'WORKING') {
          return json({ error: 'Cannot start lesson from state: ' + st.state }, 400);
        }
        eventType = 'LESSON_START';
        eventPayload.expectedDurationMin = Number(payload.expectedDurationMin) || 60;
        break;

      case 'lesson_return':
        if (st.state !== 'LESSON') {
          return json({ error: 'Employee is not on Lesson' }, 400);
        }
        eventType = 'LESSON_END';
        break;

      case 'lesson_undo':
        if (st.state !== 'LESSON') {
          return json({ error: 'Employee is not on Lesson' }, 400);
        }
        eventType = 'LESSON_UNDO';
        eventPayload.reason = payload.reason || 'Supervisor correction';
        break;

      case 'early_leave':
        if (st.state !== 'WORKING') {
          return json({ error: 'Cannot mark early leave from state: ' + st.state }, 400);
        }
        eventType = 'EARLY_LEAVE';
        eventPayload.reason = payload.reason || 'Left early / unpaid';
        break;

      case 'early_leave_undo':
        if (st.state !== 'LEFT_EARLY') {
          return json({ error: 'Employee is not marked as Left Early' }, 400);
        }
        eventType = 'EARLY_LEAVE_UNDO';
        eventPayload.reason = payload.reason || 'Supervisor correction';
        break;

      case 'logout':
        if (st.state !== 'WORKING') {
          return json({ error: 'Cannot log out from state: ' + st.state }, 400);
        }
        eventType = 'LOGOUT';
        break;

      case 'logout_undo':
        if (st.state !== 'LOGGED_OUT') {
          return json({ error: 'Employee is not logged out' }, 400);
        }
        eventType = 'LOGOUT_UNDO';
        eventPayload.reason = payload.reason || 'Supervisor correction';
        break;

      case 'undo':
        // Intelligent contextual undo: rolls back whatever state the employee is currently in
        if (st.state === 'LUNCH') eventType = 'LUNCH_UNDO';
        else if (st.state === 'TEA') eventType = 'TEA_UNDO';
        else if (st.state === 'LESSON') eventType = 'LESSON_UNDO';
        else if (st.state === 'LEFT_EARLY') eventType = 'EARLY_LEAVE_UNDO';
        else if (st.state === 'LOGGED_OUT') eventType = 'LOGOUT_UNDO';
        else if (st.state === 'WORKING' && st.eventsCount === 1) eventType = 'LOGIN_UNDO';
        else {
          return json({ error: 'No reversible active action found for this employee' }, 400);
        }
        eventPayload.reason = payload.reason || 'Supervisor correction';
        break;

      default:
        return json({ error: 'Unknown action: ' + action }, 400);
    }

    const eventId = uuidv4();
    await db.collection('daily_events').insertOne({
      id: eventId,
      date,
      areaId: areaId || null,
      employeeId,
      supervisorId: me.id,
      supervisorName: me.name || 'Supervisor',
      eventType,
      payload: eventPayload,
      timestamp: now,
      createdAt: now,
    });

    const updatedState = await computeDailyState(employeeId, areaId, date);
    return json({ ok: true, eventId, state: updatedState });
  }

  // ---------- OPERATIONS: AUDIT TIMELINE ----------
  if (p0 === 'operations' && p1 === 'events' && method === 'GET') {
    const { employeeId, date = todayStr() } = q;
    if (!employeeId) return json({ error: 'employeeId required' }, 400);

    const events = await db.collection('daily_events')
      .find({ employeeId, date })
      .sort({ timestamp: 1 })
      .toArray();

    return json({
      events: events.map(e => ({
        id: e.id,
        eventType: e.eventType,
        timestamp: e.timestamp,
        supervisorName: e.supervisorName,
        payload: e.payload,
      })),
    });
  }

  // ---------- HISTORY & DAILY METRICS ----------
  if (p0 === 'history' && method === 'GET') {
    const settings = await getSettings();
    const areaId = q.areaId || settings.currentAreaId;
    const date = q.date || todayStr();

    if (!areaId) return json({ error: 'areaId required' }, 400);

    const roster = await db.collection('rosters').findOne({ areaId, date });
    const empIds = roster ? (roster.employeeIds || []) : [];
    
    // Also include any employees that had daily_events on this date in this area
    const eventEmpIds = await db.collection('daily_events')
      .distinct('employeeId', { date, areaId });
    const allEmpIds = Array.from(new Set([...empIds, ...eventEmpIds]));

    const emps = await db.collection('users').find({ id: { $in: allEmpIds } }).toArray();
    const empMap = Object.fromEntries(emps.map(e => [e.id, e]));

    const records = [];
    for (const eid of allEmpIds) {
      const e = empMap[eid];
      if (!e) continue;
      const st = await computeDailyState(eid, areaId, date);
      if (st.eventsCount === 0 && !empIds.includes(eid)) continue;

      records.push({
        employeeId: e.id,
        name: e.name,
        username: e.username,
        designation: e.designation || 'CSR',
        shift: e.shift || 'Standard',
        state: st.state,
        loginTime: st.loginTime,
        logoutTime: st.logoutTime,
        earlyLeaveTime: st.earlyLeaveTime,
        earlyLeaveReason: st.earlyLeaveReason,
        totals: {
          workingSec: st.totalWorkingSec,
          lunchSec: st.totalLunchSec,
          teaSec: st.totalTeaSec,
          lessonSec: st.totalLessonSec,
          awaySec: st.totalAwaySec,
          correctionCount: st.correctionCount,
        },
        lunchRecords: st.lunchRecords,
        teaRecords: st.teaRecords,
        lessonRecords: st.lessonRecords,
      });
    }

    return json({
      date,
      areaId,
      records,
    });
  }

  if (p0 === 'history' && method === 'DELETE') {
    const settings = await getSettings();
    const areaId = q.areaId || settings.currentAreaId;
    const filter = { areaId };
    if (q.date) filter.date = q.date;
    if (q.all !== '1' && !q.date) return json({ error: 'Specify date or all=1' }, 400);

    const rEvents = await db.collection('daily_events').deleteMany(filter);
    const rBreaks = await db.collection('break_sessions').deleteMany(filter);
    return json({ deletedEvents: rEvents.deletedCount, deletedBreaks: rBreaks.deletedCount });
  }

  return json({ error: 'Not found' }, 404);
}

async function safeHandle(request, ctx, method) {
  try {
    const params = await ctx.params;
    return await handle(request, params, method);
  } catch (err) {
    console.error(`[API ERROR] ${method}:`, err);
    return json({ error: err.message || 'Internal Server Error' }, 500);
  }
}

export async function GET(request, ctx) { return safeHandle(request, ctx, 'GET'); }
export async function POST(request, ctx) { return safeHandle(request, ctx, 'POST'); }
export async function PATCH(request, ctx) { return safeHandle(request, ctx, 'PATCH'); }
export async function PUT(request, ctx) { return safeHandle(request, ctx, 'PUT'); }
export async function DELETE(request, ctx) { return safeHandle(request, ctx, 'DELETE'); }
