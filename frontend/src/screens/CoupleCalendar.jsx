import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, CalendarHeart, Plus, Trash2, Clock, MapPin, Users, EyeOff, Ban, CheckCircle2 } from 'lucide-react';
import { Button, TextField, Modal, Empty, ErrorState, Skeleton } from '../components/ui';
import { api, errMsg } from '../services/api';
import { subscribeCouple } from '../services/socket';
import { useAuth, useUI } from '../store';
import { pairKinds, ROW_LABEL, PLAN_LABEL } from '../couple/gender';
import { apptLabel, startsInPast, PAST_MESSAGE } from '../couple/scheduling';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const atMin = (k, min) => { const d = new Date(`${k}T00:00`); d.setMinutes(min); return d; };       // local time on date k
const minOf = (isoStr, k) => Math.round((new Date(isoStr) - new Date(`${k}T00:00`)) / 60000);
const fmtMin = (m) => new Date(2000, 0, 1, Math.floor(m / 60) % 24, m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtT = (s) => new Date(s).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const prettyDay = (k) => new Date(`${k}T00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const shortDay = (s) => new Date(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ''; } })();
const DAY_FROM = 7 * 60, DAY_TO = 23 * 60; // the part of the day couples plan around (local)
const range = (a, b, step = 30) => Array.from({ length: Math.max(0, Math.floor((b - a) / step) + 1) }, (_, i) => a + i * step);

export function CoupleCalendar({ partner, iAmHim = true, onSwap }) {
  const today = new Date();
  const [cur, setCur] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [picked, setPicked] = useState(keyOf(today));
  const [sheet, setSheet] = useState(null);            // { date, edit?: appointment, kind?: string }
  const [appts, setAppts] = useState([]);
  const [upcoming, setUpcoming] = useState([]);
  const [plans, setPlans] = useState([]);
  const [status, setStatus] = useState('loading');    // loading | ready | error
  const [error, setError] = useState('');

  const cells = useMemo(() => {
    const first = new Date(cur.getFullYear(), cur.getMonth(), 1).getDay();
    const days = new Date(cur.getFullYear(), cur.getMonth() + 1, 0).getDate();
    const total = first + days > 35 ? 42 : 35;
    return Array.from({ length: total }, (_, i) => new Date(cur.getFullYear(), cur.getMonth(), i - first + 1));
  }, [cur]);
  const fromIso = cells[0] && atMin(keyOf(cells[0]), 0).toISOString();
  const toIso = cells.length && atMin(keyOf(cells[cells.length - 1]), 24 * 60).toISOString();

  const load = useCallback(async () => {
    try {
      const [month, next, all] = await Promise.all([
        api.coupleAppointments({ from: fromIso, to: toIso }),
        api.coupleAppointments({ from: new Date().toISOString(), to: new Date(Date.now() + 60 * 864e5).toISOString() }),
        api.couplePlans({ from: fromIso, to: toIso }),
      ]);
      setAppts(month); setPlans(all); setUpcoming(next.slice(0, 3)); setStatus('ready'); setError('');
    } catch (e) { setError(errMsg(e)); setStatus('error'); }
  }, [fromIso, toIso]);

  useEffect(() => { load(); }, [load]);
  // "Modify" in the notification centre lands here with ?plan=<id>: open that invitation ready to change and send back
  const [sp, setSp] = useSearchParams();
  const planId = sp.get('plan');
  useEffect(() => {
    if (!planId || !partner) return;
    api.planInvitations().then((list) => { setSp((q) => { q.delete('plan'); return q; }, { replace: true }); const a = list.find((x) => x.id === planId); if (a) { const k = keyOf(new Date(a.start_time)); setPicked(k); setSheet({ date: k, edit: a }); } else notify('That invitation is no longer open'); }).catch(() => {}).finally(() => { const n = new URLSearchParams(sp); n.delete('plan'); setSp(n, { replace: true }); });
  }, [planId, partner]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => subscribeCouple((name) => { if (name.startsWith('appointment:') || name === 'availability:updated' || name === 'socket:reconnected') load(); }), [load]);

  const notify = useUI((s) => s.notify);
  const user = useAuth((s) => s.user);
  // colours follow the gender each person typed on their profile: me first, then my partner
  const kinds = pairKinds(user?.gender, partner?.gender, iAmHim);
  const myKind = kinds.me, theirKind = kinds.partner;
  const kindFor = (who) => (who === 'me' ? myKind : theirKind);
  // a shared meetup belongs to both of you, anything else to whoever made it
  const plansOn = (k) => plans.filter((p) => new Date(p.start_time) < atMin(k, 1440) && new Date(p.end_time) > atMin(k, 0))
    .map((p) => { const side = p.mine ? 'me' : 'partner'; return { ...p, side, sides: p.shared && partner ? ['me', 'partner'] : [side], a: Math.max(0, minOf(p.start_time, k)), b: Math.min(1440, minOf(p.end_time, k)) }; });
  const toneOf = (list) => { const on = new Set(list.flatMap((p) => p.sides)); return on.size === 2 ? 'both' : on.size ? `k-${kindFor([...on][0])}` : ''; };
  const past = picked < keyOf(today);
  const solo = !partner;
  const open = (k, extra = {}) => { setPicked(k); setSheet({ date: k, ...extra }); };
  const first = (partner?.name || 'your partner').split(' ')[0];
  const dayPlans = plansOn(picked);

  return (
    <section className="cc cc2" aria-label="Calendar">
      <div className="cal-legend" aria-label="Colour key">
        {solo
          ? <><span className={`lg k-${myKind}`}><i />Me</span><span className="lg free"><i />Free</span></>
          : <><span className={`lg k-${myKind}`}><i />Me</span><span className={`lg k-${theirKind}`}><i />{ROW_LABEL[theirKind]}</span><span className="lg both"><i />Meet</span><span className="lg free"><i />Free</span></>}
      </div>

      <div className="cal-head">
        <button className="icon-btn" aria-label="Previous month" onClick={() => setCur(new Date(cur.getFullYear(), cur.getMonth() - 1, 1))}><ChevronLeft size={20} /></button>
        <h2 aria-live="polite">{cur.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
        <button className="icon-btn" aria-label="Next month" onClick={() => setCur(new Date(cur.getFullYear(), cur.getMonth() + 1, 1))}><ChevronRight size={20} /></button>
      </div>

      <div className="cal-grid" role="grid" aria-label="Month">
        {DOW.map((d) => <span key={d} className="dow" role="columnheader">{d}</span>)}
        {cells.map((d) => {
          const k = keyOf(d), off = d.getMonth() !== cur.getMonth(), tone = toneOf(plansOn(k));
          return (
            <button key={k} role="gridcell" className={`cal-day ${off ? 'off' : ''} ${k === keyOf(today) ? 'today' : ''} ${k === picked ? 'sel' : ''}`}
              aria-label={`${prettyDay(k)}${tone ? ', has plans' : ''}`} aria-current={k === keyOf(today) ? 'date' : undefined} aria-pressed={k === picked}
              onClick={() => { setPicked(k); if (off) setCur(new Date(d.getFullYear(), d.getMonth(), 1)); }}>
              <span className="n">{d.getDate()}</span>{tone && <i className={`dot ${tone}`} aria-hidden />}
            </button>
          );
        })}
      </div>

      <DayTimelines solo={solo} day={picked} plans={dayPlans} myKind={myKind} theirKind={theirKind} partnerName={first} onSwap={kinds.known ? null : onSwap}
        onOpen={(p) => { const a = appts.find((x) => x.id === p.id); open(picked, a && !past ? { edit: a } : {}); }} />

      {past ? <p className="cc-empty">This day has passed. Pick today or a later date to plan.</p> : solo ? (
        <div className="plan-btns solo">
          <button className={`pb k-${myKind}`} onClick={() => open(picked, { kind: 'personal' })}><Plus size={17} /> Add a plan</button>
          <button className="pb pb-tg" onClick={() => open(picked, { kind: 'busy' })}><Clock size={17} /> Block time</button>
        </div>
      ) : (
        <div className="plan-btns">
          <button className={`pb k-${myKind}`} onClick={() => open(picked, { kind: 'personal' })}><CalendarHeart size={17} /> + Plan for ME</button>
          <button className={`pb k-${theirKind}`} onClick={() => notify(`Only ${first} can add plans on their side. Tap Plan Together to book something for both of you.`)}><CalendarHeart size={17} /> + Plan for {PLAN_LABEL[theirKind]}</button>
          <button className="pb pb-tg" onClick={() => open(picked, { kind: 'meetup' })}><Users size={17} /> Plan Together</button>
        </div>
      )}

      <h3 className="cc-sub">Upcoming</h3>
      {status === 'loading' && <><Skeleton h={54} r={14} /><div style={{ height: 8 }} /><Skeleton h={54} r={14} /></>}
      {status === 'error' && <ErrorState message={error} onRetry={() => { setStatus('loading'); load(); }} />}
      {status === 'ready' && upcoming.length === 0 && <p className="cc-empty">{solo ? 'Nothing planned yet. Pick a date to add a plan.' : 'Nothing planned yet. Pick a date to find time you are both free.'}</p>}
      {status === 'ready' && upcoming.map((a) => (
        <button key={a.id} className="cc-appt" onClick={() => open(keyOf(new Date(a.start_time)), { edit: a })}>
          <span className="cc-ic"><CalendarHeart size={18} /></span>
          <span className="grow"><b>{apptLabel(a)}</b><small>{shortDay(a.start_time)} · {fmtT(a.start_time)} – {fmtT(a.end_time)}</small></span>
          <ChevronRight size={18} color="var(--muted)" />
        </button>
      ))}

      {sheet && <DaySheet solo={solo} key={`${sheet.date}|${sheet.edit?.id || ''}|${sheet.kind || ''}`} {...sheet} partnerName={first} dayAppts={appts.filter((a) => keyOf(new Date(a.start_time)) === sheet.date)} onClose={() => setSheet(null)} onChanged={load} />}
    </section>
  );
}

const KINDS = [['meetup', 'Meetup', Users], ['personal', 'Personal', EyeOff], ['busy', 'Busy', Ban], ['available', 'Free', CheckCircle2]];

function DaySheet({ date, edit = null, kind = null, partnerName, dayAppts, onClose, onChanged, solo }) {
  const notify = useUI((s) => s.notify);
  const [day, setDay] = useState(date);
  const [slots, setSlots] = useState(null);           // null = loading; { me, partner, mutual, slots }
  const [slotErr, setSlotErr] = useState('');
  const [mine, setMine] = useState([]);                // my availability blocks that day
  const [form, setForm] = useState(() => (edit ? fromAppt(edit, date) : kind ? blank(kind) : null));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [invites, setInvites] = useState([]);           // pending plan invitations, both directions
  const loadInvites = useCallback(() => { if (!solo) api.planInvitations().then(setInvites).catch(() => {}); }, [solo]);
  useEffect(() => { loadInvites(); }, [loadInvites]);
  useEffect(() => subscribeCouple((n) => { if (n.startsWith('appointment:') || n === 'socket:reconnected') loadInvites(); }), [loadInvites]);
  const answer = async (a, action) => {
    setBusy(true); setErr('');
    try { await api.respondPlan(a.id, action, a.rev); notify(action === 'accept' ? 'Plan confirmed 🎉' : 'Invitation declined'); loadInvites(); onChanged(); await loadSlots(); }
    catch (e) { setErr(errMsg(e)); loadInvites(); } finally { setBusy(false); }
  };
  const dayInvites = invites.filter((a) => keyOf(new Date(a.start_time)) === day);
  const pending = form?.status === 'pending';   // editing an invitation that has not been accepted yet

  const formDate = form?.date || day;
  const dayFrom = atMin(formDate, DAY_FROM).toISOString(), dayTo = atMin(formDate, DAY_TO).toISOString();

  const loadSlots = useCallback(async () => {
    try {
      const [s, av] = await Promise.all([
        solo ? { me: [], partner: [], mutual: [], slots: [] } : api.coupleSlots({ from: dayFrom, to: dayTo, ignoreId: form?.id, notBefore: new Date(Math.ceil(Date.now() / 1800000) * 1800000).toISOString() }),
        api.availability({ from: atMin(formDate, 0).toISOString(), to: atMin(formDate, 24 * 60).toISOString() }),
      ]);
      setSlots(s); setMine(av); setSlotErr('');
    } catch (e) { setSlotErr(errMsg(e)); setSlots({ me: [], partner: [], mutual: [], slots: [] }); }
  }, [dayFrom, dayTo, formDate, form?.id, solo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSlots(null); loadSlots(); }, [loadSlots]);
  useEffect(() => subscribeCouple((n) => { if (n.startsWith('appointment:') || n === 'availability:updated' || n === 'socket:reconnected') loadSlots(); }), [loadSlots]);
  useEffect(() => { const f = (e) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f); }, [onClose]);

  // minutes-from-midnight sets for the form's date
  const cellSet = useMemo(() => new Set((slots?.slots || []).map((c) => minOf(c.start, formDate))), [slots, formDate]);
  const mutualRanges = useMemo(() => (slots?.mutual || []).map((r) => ({ a: minOf(r.start, formDate), b: minOf(r.end, formDate) })), [slots, formDate]);
  const meetup = form?.kind === 'meetup';
  const isPast = (m) => startsInPast(atMin(formDate, m));
  const moved = !form?.id || atMin(formDate, form.start).getTime() !== new Date(dayAppts.find((a) => a.id === form.id)?.start_time).getTime();
  const startOk = (m) => !isPast(m) && (!meetup || cellSet.has(m));
  const endOk = (m) => !meetup || (m > form.start && range(form.start, m - 30).every((x) => cellSet.has(x)));
  const startOpts = meetup ? range(DAY_FROM, DAY_TO - 30) : range(0, 24 * 60 - 30);
  const endOpts = meetup ? range(DAY_FROM + 30, DAY_TO) : range(30, 24 * 60);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setNum = (k) => (e) => {
    const v = Number(e.target.value), next = { ...form, [k]: v };
    if (k === 'start' && next.end <= v) next.end = Math.min(v + 60, meetup ? DAY_TO : 24 * 60);
    setForm(next);
  };
  const pickRange = (r) => setForm({ ...(form || blank('meetup', formDate)), kind: 'meetup', start: r.a, end: Math.min(r.b, r.a + 90) });
  const startKind = (k) => { setErr(''); setForm({ ...blank(k, formDate), ...(form ? { title: form.title, location: form.location, notes: form.notes } : {}) }); };

  const submit = async () => {
    setErr('');
    const f = form, d = f.date, start = atMin(d, f.start).toISOString(), end = atMin(d, f.end).toISOString();
    if (moved && startsInPast(start)) return setErr(PAST_MESSAGE);
    if (f.end <= f.start) return setErr('End time must be after the start time');
    if ((f.kind === 'meetup' || f.kind === 'personal') && !f.title.trim()) return setErr('Give it a name');
    if (f.kind === 'meetup' && !f.location.trim()) return setErr('Add a location so ' + partnerName + ' knows where');
    setBusy(true);
    try {
      if (f.kind === 'busy' || f.kind === 'available') { await api.addAvailability({ availability_type: f.kind, start_time: start, end_time: end }); notify(f.kind === 'busy' ? 'Marked as busy' : 'Marked as available'); }
      else {
        const body = { title: f.title, location: f.location, notes: f.notes, start_time: start, end_time: end, visibility: f.kind === 'personal' ? 'private' : 'shared', window: { start: atMin(d, DAY_FROM).toISOString(), end: atMin(d, DAY_TO).toISOString() } };
        if (f.id) { await api.updateAppointment(f.id, { ...body, rev: f.rev }); notify(pending ? `Changes sent to ${partnerName}` : 'Appointment updated'); } else { await api.createAppointment(body); notify(f.kind === 'meetup' && !solo ? `Invitation sent to ${partnerName}` : 'Added to your calendar'); }
      }
      setForm(null); onChanged(); await loadSlots();
    } catch (e) {
      const code = e?.response?.data?.code;
      setErr(errMsg(e)); if (code === 'overlap' || code === 'not_mutually_free' || code === 'stale') { loadSlots(); onChanged(); }
    } finally { setBusy(false); }
  };
  const cancelAppt = async () => {
    if (!confirmCancel) return setConfirmCancel(true);
    setBusy(true);
    try { await api.cancelAppointment(form.id); notify(pending ? 'Invitation withdrawn' : 'Appointment cancelled'); setForm(null); setConfirmCancel(false); onChanged(); await loadSlots(); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  const removeBlock = async (b) => { try { await api.deleteAvailability(b.id); await loadSlots(); } catch (e) { notify(errMsg(e)); } };

  return (
    <Modal open onClose={onClose} title={prettyDay(formDate)}>
      <p className="cc-tz">Times are in your local time{tz ? ` (${tz})` : ''}</p>

      {!solo && <Bars slots={slots} formDate={formDate} partnerName={partnerName} />}
      {slotErr && <p className="err" role="alert">{slotErr}</p>}
      {!solo && slots && mutualRanges.length === 0 && !slotErr && <p className="cc-note">You are not both free at any point on this day. Try another date, or free up some time.</p>}
      {mutualRanges.length > 0 && (
        <div className="cc-chips" aria-label="Times you are both free">
          {mutualRanges.map((r) => <button key={r.a} className="cc-chip" onClick={() => pickRange(r)}>{fmtMin(r.a)} – {fmtMin(r.b)}</button>)}
        </div>
      )}

      {dayInvites.length > 0 && !form && (<>
        <h4 className="cc-h4">Invitations</h4>
        {dayInvites.map((a) => (
          <div key={a.id} className="cc-appt cc-invite" style={{ flexWrap: 'wrap' }}>
            <span className="cc-ic"><CalendarHeart size={18} /></span>
            <span className="grow"><b>{apptLabel(a)}</b><small>{fmtT(a.start_time)} – {fmtT(a.end_time)} · {a.incoming ? `from ${partnerName}` : `waiting for ${partnerName}`}</small></span>
            <span style={{ display: 'flex', gap: 8, width: '100%', marginTop: 8 }}>
              {a.incoming ? (<>
                <Button variant="outline" className="btn-sm" disabled={busy} onClick={() => answer(a, 'decline')}>Decline</Button>
                <Button variant="outline" className="btn-sm" disabled={busy} onClick={() => { setErr(''); setConfirmCancel(false); setForm(fromAppt(a, day)); }}>Modify</Button>
                <Button className="btn-sm" loading={busy} onClick={() => answer(a, 'accept')}>Accept</Button>
              </>) : (
                <Button variant="outline" className="btn-sm" disabled={busy} onClick={() => { setErr(''); setConfirmCancel(false); setForm(fromAppt(a, day)); }}>Edit &amp; resend</Button>
              )}
            </span>
          </div>
        ))}
        {err && <p className="err" role="alert">{err}</p>}
      </>)}

      {dayAppts.length > 0 && !form && (<>
        <h4 className="cc-h4">On this day</h4>
        {dayAppts.map((a) => (
          <button key={a.id} className="cc-appt" onClick={() => { setConfirmCancel(false); setErr(''); setForm(fromAppt(a, day)); }}>
            <span className="cc-ic">{a.visibility === 'private' ? <EyeOff size={18} /> : <CalendarHeart size={18} />}</span>
            <span className="grow"><b>{apptLabel(a)}</b><small>{fmtT(a.start_time)} – {fmtT(a.end_time)}{a.visibility === 'private' ? ' · only you' : ''}</small></span>
          </button>
        ))}
      </>)}

      {mine.length > 0 && !form && (<>
        <h4 className="cc-h4">My availability</h4>
        {mine.map((b) => (
          <div key={b.id} className="cc-block">
            <span className={`cc-tag ${b.availability_type}`}>{b.availability_type === 'busy' ? 'Busy' : 'Free'}</span>
            <span className="grow">{fmtT(b.start_time)} – {fmtT(b.end_time)}</span>
            <button className="icon-btn" aria-label={`Remove ${b.availability_type} block at ${fmtT(b.start_time)}`} onClick={() => removeBlock(b)}><Trash2 size={16} color="#8a6df0" /></button>
          </div>
        ))}
      </>)}

      {!form && day >= keyOf(new Date()) && (
        <div className="cc-actions" style={{ marginTop: 14 }}>
          {!solo && <Button onClick={() => { setErr(''); setForm(blank('meetup', day, mutualRanges[0])); }}><Plus size={18} /> Book a meetup</Button>}
          <Button variant="outline" onClick={() => { setErr(''); setForm(blank(solo ? 'personal' : 'busy', day)); }}>{solo ? 'Add a plan' : 'Add busy / free / personal'}</Button>
        </div>
      )}

      {form && (
        <form className="cc-form" onSubmit={(e) => { e.preventDefault(); submit(); }} aria-label={form.id ? 'Edit appointment' : 'New entry'}>
          {pending && <p className="cc-note"><Clock size={14} /> {form.incoming ? `${partnerName} invited you. Change anything you like, then send it back.` : `Waiting for ${partnerName} to answer. Edit it and resend if the plan changed.`}</p>}
          {!form.id && (
            <div className="seg" role="tablist" aria-label="What are you adding?">
              {KINDS.filter(([k]) => !solo || k === 'personal' || k === 'busy').map(([k, l, I]) => <button type="button" key={k} role="tab" aria-selected={form.kind === k} className={form.kind === k ? 'active' : ''} onClick={() => startKind(k)}><I size={14} />{l}</button>)}
            </div>
          )}
          {!solo && form.kind === 'personal' && <p className="cc-note"><EyeOff size={14} /> Only you see this. {partnerName} just sees you as busy.</p>}
          {(form.kind === 'meetup' || form.kind === 'personal') && (<>
            <TextField placeholder={form.kind === 'meetup' ? 'Meetup name (e.g. Coffee Date)' : 'What is it?'} value={form.title} onChange={set('title')} maxLength={80} aria-label="Name" />
            <TextField icon={MapPin} placeholder={form.kind === 'meetup' ? 'Location (e.g. Cubbon Park)' : 'Location (optional)'} value={form.location} onChange={set('location')} maxLength={120} aria-label="Location" />
          </>)}
          <div className="cc-times">
            <label className="cc-sel"><span>Date</span><input type="date" value={form.date} min={keyOf(new Date())} onChange={(e) => e.target.value >= keyOf(new Date()) && setForm({ ...form, date: e.target.value, ...(startsInPast(atMin(e.target.value, form.start)) ? upcomingTimes() : {}) })} /></label>
            <label className="cc-sel"><span>Starts</span>
              <select value={form.start} onChange={setNum('start')}>{startOpts.map((m) => <option key={m} value={m} disabled={!startOk(m)}>{fmtMin(m)}</option>)}</select></label>
            <label className="cc-sel"><span>Ends</span>
              <select value={form.end} onChange={setNum('end')}>{endOpts.map((m) => <option key={m} value={m} disabled={!endOk(m)}>{fmtMin(m)}</option>)}</select></label>
          </div>
          {meetup && slots && !startOk(form.start) && <p className="cc-note">That start time is not free for both of you. Pick one of the times above.</p>}
          {(form.kind === 'meetup' || form.kind === 'personal') && <div className="field"><label className="input textarea-box"><textarea rows={2} placeholder="Notes (optional, only you can see them)" value={form.notes} onChange={set('notes')} maxLength={500} aria-label="Notes" /></label></div>}
          {err && <p className="err" role="alert">{err}</p>}
          <div className="cc-actions">
            <Button type="submit" loading={busy}>{pending ? (form.incoming ? 'Send changes' : 'Resend invitation') : form.id ? 'Save changes' : form.kind === 'meetup' ? 'Send invitation' : form.kind === 'personal' ? 'Add to my calendar' : form.kind === 'busy' ? 'Mark busy' : 'Mark available'}</Button>
            <Button type="button" variant="outline" onClick={() => { setForm(null); setErr(''); setConfirmCancel(false); }}>Back</Button>
          </div>
          {form.id && <button type="button" className="cc-danger" disabled={busy} onClick={cancelAppt}>{confirmCancel ? (pending ? 'Tap again to withdraw this invitation' : 'Tap again to cancel this appointment') : (pending ? 'Withdraw invitation' : 'Cancel appointment')}</button>}
        </form>
      )}
    </Modal>
  );
}

function Bars({ slots, formDate, partnerName }) {
  if (!slots) return <Skeleton h={92} r={14} />;
  const cellsN = (DAY_TO - DAY_FROM) / 30;
  const row = (free) => {
    const rs = free.map((r) => ({ a: minOf(r.start, formDate), b: minOf(r.end, formDate) }));
    return Array.from({ length: cellsN }, (_, i) => { const s = DAY_FROM + i * 30; return rs.some((r) => r.a <= s && s + 30 <= r.b); });
  };
  const rows = [['You', row(slots.me)], [partnerName, row(slots.partner)], ['Both', row(slots.mutual)]];
  const sum = (free) => free.length ? free.map((r) => `${fmtT(r.start)} to ${fmtT(r.end)}`).join(', ') : 'no free time';
  return (
    <div className="cc-bars" role="img" aria-label={`Free time. You: ${sum(slots.me)}. ${partnerName}: ${sum(slots.partner)}. Both: ${sum(slots.mutual)}.`}>
      {rows.map(([name, cs]) => (
        <div key={name} className="cc-bar"><span>{name}</span><div className={name === 'Both' ? 'both' : ''}>{cs.map((on, i) => <i key={i} className={on ? 'on' : ''} />)}</div></div>
      ))}
      <div className="cc-scale" aria-hidden><span>{fmtMin(DAY_FROM)}</span><span>{fmtMin(15 * 60)}</span><span>{fmtMin(DAY_TO)}</span></div>
    </div>
  );
}

// Next half hour from now, as minutes of the day.
function upcomingTimes() {
  const n = new Date(), start = Math.min(23 * 60 + 30, Math.ceil((n.getHours() * 60 + n.getMinutes() + 1) / 30) * 30);
  return { start, end: Math.min(24 * 60, start + 60) };
}
function blank(kind, date = keyOf(new Date()), r = null) {
  const t = r ? { start: r.a, end: Math.min(r.b, r.a + 90) } : { start: 18 * 60, end: 19 * 60 + 30 };
  return { kind, date, title: '', location: '', notes: '', ...(startsInPast(atMin(date, t.start)) ? upcomingTimes() : t) };
}

// The picked day as hourly partitions: one row for Him, one for Her and one for Both (plans made together).
// Blue = his plan, orange = her plan, red = planned together, black = nothing planned.
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const AXIS = [[0, '12 AM', 'start'], [6, '6 AM'], [12, '12 PM'], [18, '6 PM'], [24, '12 AM', 'end']];
const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
function DayTimelines({ day, plans, myKind, theirKind, partnerName, onSwap, onOpen, solo }) {
  const kindFor = (who) => (who === 'me' ? myKind : theirKind);
  const names = { me: 'You', partner: partnerName };
  // Me first (coloured by my gender), then my partner, then Both
  const rows = solo ? [['me', 'ME']] : [['me', 'ME'], ['partner', ROW_LABEL[theirKind]], ['both', 'MEET']];
  const together = (p) => p.sides.length === 2;
  const stateAt = (row, h) => {
    const a = h * 60, b = a + 60;
    // plans made together show red in the MEET row only; the Me and partner rows keep to each person's own plans
    const hit = plans.filter((p) => p.a < b && p.b > a && (row === 'both' ? together(p) : !together(p) && p.sides.includes(row)));
    if (!hit.length) return '';
    return row === 'both' ? 'tg' : 'own';
  };
  const said = (row) => {
    const list = plans.filter((p) => (row === 'both' ? together(p) : !together(p) && p.sides.includes(row)));
    return list.length ? list.map((p) => `${p.label}, ${fmtMin(p.a)} to ${fmtMin(p.b)}`).join('. ') : 'nothing planned';
  };
  return (
    <div className="tl">
      <b className="tl-title">{prettyDay(day)}</b>
      <div className="tl-card">
        {rows.map(([row, label]) => (
          <div key={row} className={`tl-row ${row} ${row === 'both' ? '' : `k-${kindFor(row)}`}`}>
            <span className="tl-label">{label}</span>
            <div className="tl-blocks" role="img" aria-label={`${row === 'both' ? 'Meet' : names[row]}: ${said(row)}`}>
              {HOURS.map((h) => <i key={h} className={stateAt(row, h)} title={`${hourLabel(h)}`} />)}
            </div>
          </div>
        ))}
        <div className="tl-row axis" aria-hidden><span className="tl-label" /><div className="tl-axis">{AXIS.map(([h, t, edge]) => <span key={h} className={edge || ''} style={{ left: `${(h / 24) * 100}%` }}>{t}</span>)}</div></div>
      </div>
      {plans.length === 0 && <p className="cc-empty">{solo ? 'You are free. The blocks fill in when you plan something.' : 'Nothing planned. The blocks fill in when either of you plans something.'}</p>}
      {plans.map((p) => (
        <button key={p.id} className={`hh-plan ${together(p) ? 'both' : `k-${kindFor(p.side)}`}`} onClick={() => onOpen(p)}>
          <span className="grow">{p.label}<small>{together(p) ? 'Planned together' : names[p.side]}</small></span>
          <small>{fmtMin(p.a)} – {fmtMin(p.b)}</small>
        </button>
      ))}
      {!solo && onSwap && <button className="hh-swap" onClick={onSwap}>Swap Him and Her</button>}
    </div>
  );
}
function fromAppt(a, day) {
  const k = keyOf(new Date(a.start_time));
  return { id: a.id, rev: a.rev, status: a.status, incoming: !!a.incoming, kind: a.visibility === 'private' ? 'personal' : 'meetup', date: k || day, title: a.title, location: a.location || '', notes: a.notes || '', start: minOf(a.start_time, k), end: minOf(a.end_time, k) };
}
