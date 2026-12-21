// Send Me/U admin dashboard. Static, no build step. Talks to /api/v1/admin on the same origin; the SERVER enforces roles,
// this page only hides what you cannot use. Tokens live in sessionStorage (cleared when the tab closes).
(() => {
  const API = '/api/v1';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { /* private mode */ } } };
  let me = null, tab = 'overview';

  async function raw(method, path, body, retry = true) {
    const r = await fetch(API + path, { method, headers: { 'content-type': 'application/json', ...(store.get('at') ? { authorization: 'Bearer ' + store.get('at') } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401 && retry && store.get('rt')) {
      const rr = await fetch(API + '/auth/refresh', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: store.get('rt') }) });
      if (rr.ok) { const d = await rr.json(); store.set('at', d.accessToken); store.set('rt', d.refreshToken); return raw(method, path, body, false); }
      store.set('at', null); store.set('rt', null); location.reload(); throw new Error('Session expired');
    }
    const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = { message: t }; }
    if (!r.ok) throw new Error(d?.message || d?.error?.message || 'Request failed (' + r.status + ')');
    return d;
  }
  const get = (p) => raw('GET', p); const post = (p, b) => raw('POST', p, b || {});
  const date = (v) => (v ? new Date(v).toLocaleString() : '—');
  const fmt = (n) => Number(n || 0).toLocaleString();

  function login(err = '', ok = '') {
    $('#app').innerHTML = `<form class="login" id="f"><h1>Send Me/U Admin</h1>${ok ? `<div class="tag ok" style="justify-self:start">${esc(ok)}</div>` : ''}
      <label>Email or username<br><input name="id" type="text" autocomplete="username" placeholder="support@aiyyaarglobalsolutions.com" required style="width:100%"></label>
      <label>Password<br><input name="pw" type="password" autocomplete="current-password" required style="width:100%"></label>
      <label style="display:flex;gap:8px;align-items:flex-start"><input name="terms" type="checkbox" required style="margin-top:3px"><span class="mute">I agree to the Terms &amp; Conditions and Privacy Policy</span></label>
      <button class="b">Sign in</button><div class="err">${esc(err)}</div></form>`;
    $('#f').onsubmit = async (e) => {
      e.preventDefault(); const f = new FormData(e.target); const btn = e.target.querySelector('button'); btn.disabled = true;
      try {
        const d = await fetch(API + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: String(f.get('id')).trim(), password: f.get('pw'), termsAccepted: true, termsVersion: (window.ADMIN_CFG || {}).termsVersion, deviceName: 'Admin dashboard', platform: 'web' }) });
        const j = await d.json().catch(() => ({})); if (!d.ok) throw new Error(j.message || j.error?.message || 'Sign in failed');
        store.set('at', j.accessToken); store.set('rt', j.refreshToken); start();
      } catch (x) { login(x.message); }
    };
  }

  const TABS = [['overview', 'Overview'], ['users', 'Users'], ['reports', 'Reports'], ['content', 'Content'], ['audit', 'Audit log', true], ['system', 'System', true], ['account', 'Account']];
  function shell() {
    const isAdmin = me.role === 'ADMIN';
    $('#app').innerHTML = `<header><h1>Send Me/U Admin</h1><nav>${TABS.filter((t) => !t[2] || isAdmin).map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</nav><span class="sp"></span>
      <span class="mute">${esc(me.name || me.username)} · ${esc(me.role)}</span><button class="b g" id="out">Sign out</button></header><main id="main"></main>`;
    document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => { tab = b.dataset.t; shell(); render(); }));
    $('#out').onclick = async () => { try { await post('/auth/logout', { refreshToken: store.get('rt') }); } catch { /* already gone */ } store.set('at', null); store.set('rt', null); location.reload(); };
  }
  const main = () => $('#main');
  const loading = () => (main().innerHTML = '<p class="mute">Loading…</p>');
  const fail = (e) => (main().innerHTML = `<p class="err">${esc(e.message)}</p>`);
  async function render() { loading(); try { await ({ overview, users, reports, content, audit, system, account }[tab])(); } catch (e) { fail(e); } }

  async function overview() {
    const [s, a] = await Promise.all([get('/admin/stats'), get('/admin/analytics?days=14')]);
    const cards = [['Users', s.users], ['Online now', s.onlineNow], ['Unverified', s.unverified], ['Staff', s.staff], ['Active (7d)', s.activeUsers7d], ['New (24h)', s.newUsers24h], ['New (7d)', s.newUsers7d], ['Messages (24h)', s.messages24h], ['Live stories', s.liveStories], ['Posts', s.posts], ['Calls (24h)', s.calls24h], ['Couples', s.activeCouples], ['Open reports', s.openReports], ['Suspended', s.suspended], ['Connected now', s.socketsConnected]];
    const bars = (rows) => { const max = Math.max(1, ...rows.map((r) => r.count)); return rows.length ? rows.map((r) => `<div title="${esc(r.date)}: ${r.count}" style="display:inline-block;width:${100 / Math.max(rows.length, 1) - 1}%;height:${Math.max(2, (r.count / max) * 70)}px;background:var(--brand);margin-right:1%;vertical-align:bottom;border-radius:3px 3px 0 0"></div>`).join('') : '<span class="mute">No data yet</span>'; };
    main().innerHTML = `<div class="cards">${cards.map(([l, v]) => `<div class="card"><b>${fmt(v)}</b><span>${l}</span></div>`).join('')}</div>
      ${[['Sign-ups per day', a.signups], ['Messages per day', a.messages], ['Stories per day', a.stories], ['Calls per day', a.calls]].map(([t, r]) => `<div class="card" style="margin-bottom:12px"><span>${t} (last ${a.days} days)</span><div style="height:76px;margin-top:8px;display:flex;align-items:flex-end">${bars(r)}</div></div>`).join('')}`;
  }

  // ───── users ─────
  const PAGE = 25;
  let uq = { q: '', status: '', role: '', verified: '', sort: 'newest', offset: 0 };
  const qs = (o) => Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  const ago = (v) => { if (!v) return 'never'; const t = (Date.now() - new Date(v).getTime()) / 1000; return t < 60 ? 'just now' : t < 3600 ? Math.floor(t / 60) + ' min ago' : t < 86400 ? Math.floor(t / 3600) + ' h ago' : Math.floor(t / 86400) + ' d ago'; };
  const initials = (n) => esc(String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase());
  const avatar = (u, size = 34) => (u.avatar ? `<img class="av" src="${esc(u.avatar)}" alt="" width="${size}" height="${size}">` : `<span class="av ph" style="width:${size}px;height:${size}px;font-size:${Math.round(size / 2.6)}px">${initials(u.name)}</span>`);
  const opts = (list, cur, first) => `${first ? `<option value="">${first}</option>` : ''}${list.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('')}`;
  function modal(html, closable = true) {
    const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div>${html}</div>`; document.body.appendChild(m);
    if (closable) { m.addEventListener('click', (e) => { if (e.target === m) m.remove(); }); const x = m.querySelector('[data-close]'); if (x) x.onclick = () => m.remove(); }
    return m;
  }

  async function users() {
    const d = await get('/admin/users?' + qs({ limit: PAGE, offset: uq.offset, q: uq.q, status: uq.status, role: uq.role, verified: uq.verified, sort: uq.sort }));
    const isAdmin = me.role === 'ADMIN'; const from = d.total ? uq.offset + 1 : 0; const to = Math.min(uq.offset + PAGE, d.total);
    main().innerHTML = `<div class="row"><input id="q" placeholder="Search name, @username, email or phone" value="${esc(uq.q)}" style="min-width:260px;flex:1">
        <select id="st">${opts([['active', 'Active'], ['suspended', 'Suspended'], ['deleted', 'Deleted']], uq.status, 'Any status')}</select>
        <select id="ro">${opts([['USER', 'Users'], ['MODERATOR', 'Moderators'], ['ADMIN', 'Admins']], uq.role, 'Any role')}</select>
        <select id="vf">${opts([['yes', 'Verified'], ['no', 'Not verified']], uq.verified, 'Any verification')}</select>
        <select id="so">${opts([['newest', 'Newest first'], ['oldest', 'Oldest first'], ['lastSeen', 'Recently active'], ['name', 'Name A-Z']], uq.sort)}</select>
        <button class="b" id="go">Search</button>${isAdmin ? '<button class="b g" id="csv">Export CSV</button>' : ''}</div>
      <p class="mute" style="margin:0 0 10px">${fmt(d.total)} account${d.total === 1 ? '' : 's'}${d.total ? ` · showing ${from}-${to}` : ''} · click a row for full details</p>
      ${d.items.length ? `<table class="utable"><tr><th>User</th><th>Email / phone</th><th>Role</th><th>Status</th><th>Joined</th><th>Last seen</th></tr>${d.items.map((u) => `<tr class="click" data-id="${esc(u.id)}">
        <td><div class="who">${avatar(u)}<span><b>${esc(u.name)}</b>${u.verified ? ' <span class="tag ok" title="Verified badge">✓</span>' : ''}<br><span class="mute">@${esc(u.username)}</span></span></div></td>
        <td>${esc(u.email)}${u.emailVerified ? '' : ' <span class="tag warn" title="Email not verified">unverified</span>'}<br><span class="mute">${esc(u.phone || '—')}</span></td>
        <td>${u.role === 'USER' ? '<span class="mute">User</span>' : `<span class="tag warn">${esc(u.role)}</span>`}</td>
        <td><span class="tag ${u.status === 'active' ? 'ok' : 'bad'}">${esc(u.status)}</span>${u.suspendedReason ? `<br><span class="mute">${esc(u.suspendedReason)}</span>` : ''}</td>
        <td>${date(u.createdAt)}</td><td>${u.online ? '<span class="dot on"></span>Online' : esc(ago(u.lastSeenAt))}</td></tr>`).join('')}</table>` : '<div class="card mute">No accounts match these filters.</div>'}
      <div class="row" style="margin-top:12px;justify-content:space-between"><button class="b g" id="prev" ${uq.offset ? '' : 'disabled'}>← Previous</button><button class="b g" id="next" ${to >= d.total ? 'disabled' : ''}>Next →</button></div>`;
    const read = () => { uq = { q: $('#q').value.trim(), status: $('#st').value, role: $('#ro').value, verified: $('#vf').value, sort: $('#so').value, offset: 0 }; };
    const go = () => { read(); users().catch(fail); };
    $('#go').onclick = go; $('#q').onkeydown = (e) => e.key === 'Enter' && go();
    ['st', 'ro', 'vf', 'so'].forEach((i) => ($('#' + i).onchange = go));
    $('#prev').onclick = () => { uq.offset = Math.max(0, uq.offset - PAGE); users().catch(fail); };
    $('#next').onclick = () => { uq.offset += PAGE; users().catch(fail); };
    document.querySelectorAll('tr.click').forEach((r) => (r.onclick = () => userDetail(r.dataset.id)));
    const csv = $('#csv'); if (csv) csv.onclick = async () => {
      csv.disabled = true;
      try {
        const r = await fetch(API + '/admin/users/export.csv?' + qs({ q: uq.q, status: uq.status, role: uq.role, verified: uq.verified, sort: uq.sort }), { headers: { authorization: 'Bearer ' + store.get('at') } });
        if (!r.ok) throw new Error('Export failed (' + r.status + ')');
        const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = 'sendmeu-users-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      } catch (e) { alert(e.message); } finally { csv.disabled = false; }
    };
  }

  async function userDetail(id) {
    const u = await get('/admin/users/' + id).catch((e) => { alert(e.message); return null; }); if (!u) return;
    const isAdmin = me.role === 'ADMIN'; const c = u.counts; const self = u.id === me.id;
    const kv = (k, v) => `<div class="kv"><span class="mute">${k}</span><span>${v == null || v === '' ? '—' : v}</span></div>`;
    const tick = (ok, at) => (ok ? `<span class="tag ok">verified</span>${at ? ' <span class="mute">' + date(at) + '</span>' : ''}` : '<span class="tag warn">not verified</span>');
    const m = modal(`<div class="who" style="margin-bottom:10px">${avatar(u, 56)}<span style="flex:1"><h3 style="margin:0">${esc(u.name)}${u.verified ? ' <span class="tag ok">✓ badge</span>' : ''}</h3><span class="mute">@${esc(u.username)} · ${esc(u.role)}</span></span><button class="b g" data-close>Close</button></div>
      <div class="row" style="margin-bottom:8px"><span class="tag ${u.status === 'active' ? 'ok' : 'bad'}">${esc(u.status)}</span>${u.online ? '<span class="tag ok">online now</span>' : ''}${u.isPrivate ? '<span class="tag">private account</span>' : ''}</div>
      ${u.suspendedReason ? `<p class="err">Suspended: ${esc(u.suspendedReason)}</p>` : ''}
      <div class="grid2">${kv('Email', esc(u.email))}${kv('Email status', tick(u.emailVerified, u.emailVerifiedAt))}${kv('Phone', esc(u.phone))}${kv('Phone status', u.phone ? tick(u.phoneVerified, u.phoneVerifiedAt) : '—')}
        ${kv('Gender', esc(u.gender))}${kv('Location', esc(u.location))}${isAdmin ? kv('Date of birth', u.dateOfBirth ? new Date(u.dateOfBirth).toLocaleDateString() : '') : ''}${kv('Joined', date(u.createdAt))}
        ${kv('Last seen', u.lastSeenAt ? date(u.lastSeenAt) + ' (' + ago(u.lastSeenAt) + ')' : 'never')}${kv('Couple', u.couple ? 'with @' + esc(u.couple.partner.username) : 'Not connected')}
        ${isAdmin ? kv('Failed sign-ins', u.failedLogins) : ''}${isAdmin && u.lockedUntil && new Date(u.lockedUntil) > new Date() ? kv('Locked until', date(u.lockedUntil)) : ''}</div>
      ${u.profile.bio || u.profile.about ? `<div class="card" style="margin:10px 0"><span class="mute">Bio</span><br>${esc(u.profile.bio || u.profile.about)}</div>` : ''}
      <div class="cards" style="margin:12px 0">${[['Followers', c.followers], ['Following', c.following], ['Posts', c.posts], ['Stories', c.stories], ['Messages sent', c.messagesSent], ['Devices', c.devices], ['Live sessions', c.activeSessions], ['Reports against', c.reportsAgainst], ['Reports filed', c.reportsFiled], ['Support tickets', c.supportTickets]].map(([l, v]) => `<div class="card sm"><b>${fmt(v)}</b><span>${l}</span></div>`).join('')}</div>
      ${u.sessions ? `<h4 style="margin:6px 0">Recent sign-ins</h4>${u.sessions.length ? `<table><tr><th>Device</th><th>IP</th><th>Last active</th><th></th></tr>${u.sessions.map((x) => `<tr><td>${esc(x.device || x.platform || 'Unknown')}<br><span class="mute">${esc(x.platform || '')}</span></td><td>${esc(x.ip || '—')}</td><td>${date(x.lastActiveAt)}</td><td>${x.active ? '<span class="tag ok">active</span>' : '<span class="tag">ended</span>'}</td></tr>`).join('')}</table>` : '<p class="mute">No sign-ins recorded.</p>'}` : ''}
      ${isAdmin && !self ? `<h4 style="margin:12px 0 6px">Actions</h4><div class="row">
        ${u.role !== 'ADMIN' && u.status === 'active' ? '<button class="b d" data-a="suspend">Suspend</button>' : ''}${u.status === 'suspended' ? '<button class="b g" data-a="unsuspend">Unsuspend</button>' : ''}
        <button class="b g" data-a="verify">${u.verified ? 'Remove verified badge' : 'Give verified badge'}</button>${c.activeSessions ? '<button class="b g" data-a="signout">Force sign-out</button>' : ''}
        <select id="role">${opts([['USER', 'Role: User'], ['MODERATOR', 'Role: Moderator'], ['ADMIN', 'Role: Admin']], u.role)}</select></div>` : ''}`);
    const act = async (fn) => { try { await fn(); m.remove(); await userDetail(id); if (tab === 'users') users().catch(fail); } catch (e) { alert(e.message); } };
    m.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'suspend') { const reason = prompt('Reason for suspension (shown in the audit log)'); if (reason) act(() => post(`/admin/users/${id}/suspend`, { reason })); }
      else if (a === 'unsuspend') act(() => post(`/admin/users/${id}/unsuspend`));
      else if (a === 'verify') act(() => raw('PATCH', `/admin/users/${id}/verified`, { verified: !u.verified }));
      else if (a === 'signout') { if (confirm('Sign this person out of every device?')) act(() => post(`/admin/users/${id}/revoke-sessions`)); }
    }));
    const role = m.querySelector('#role'); if (role) role.onchange = () => { if (confirm(`Change ${u.name}'s role to ${role.value}? They will be signed out.`)) act(() => raw('PATCH', `/admin/users/${id}/role`, { role: role.value })); else role.value = u.role; };
  }

  async function reports(status = 'open') {
    const d = await get(`/admin/reports?status=${status}&limit=50`);
    main().innerHTML = `<div class="row"><select id="st">${['open', 'reviewing', 'resolved', 'dismissed', 'all'].map((s) => `<option ${s === status ? 'selected' : ''}>${s}</option>`).join('')}</select><span class="mute">${fmt(d.total)} reports</span></div>
      <table><tr><th>Reported</th><th>Reason</th><th>By</th><th>When</th><th></th></tr>${d.items.map((r) => `<tr><td><b>${esc(r.targetType)}</b><br><span class="mute">${esc(r.reportedUser ? '@' + r.reportedUser.username : '')}</span></td><td>${esc(r.reason)}<br><span class="mute">${esc(r.details)}</span></td><td>@${esc(r.reporter?.username)}</td><td>${date(r.createdAt)}</td><td><button class="b" data-r="${r.id}">Review</button></td></tr>`).join('') || '<tr><td colspan="5" class="mute">Nothing here 🎉</td></tr>'}</table>`;
    $('#st').onchange = (e) => reports(e.target.value).catch(fail);
    document.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => review(b.dataset.r, status)));
  }
  async function review(id, status) {
    const r = await get('/admin/reports/' + id); const it = r.item;
    const m = document.createElement('div'); m.className = 'modal';
    const isAdmin = me.role === 'ADMIN';
    m.innerHTML = `<div><h3 style="margin:0">Report: ${esc(r.targetType)}</h3><div class="mute">${esc(r.reason)} — ${esc(r.details)}</div>
      <div class="card">${!it ? '<span class="mute">The reported item no longer exists.</span>' : it.deleted ? '<span class="mute">Already removed.</span>' : `${it.text ? `<pre>${esc(it.text)}</pre>` : ''}${it.caption ? `<pre>${esc(it.caption)}</pre>` : ''}${it.media ? `<img class="thumb" src="${esc(it.media)}" alt="">` : ''}${(it.attachments || []).map((a) => `<a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.name || a.kind)}</a>`).join('<br>')}`}</div>
      <label>Note (internal)<textarea id="note" rows="2" style="width:100%"></textarea></label>
      <div class="row"><button class="b g" data-a="dismiss">Dismiss</button><button class="b" data-a="warn">Warn user</button><button class="b d" data-a="remove_content">Remove content</button>${isAdmin ? '<button class="b d" data-a="suspend">Suspend user</button>' : ''}<button class="b g" id="x">Close</button></div><div class="err" id="e"></div></div>`;
    document.body.appendChild(m); $('#x', m).onclick = () => { m.remove(); reports(status); };
    m.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => { try { await post(`/admin/reports/${id}/resolve`, { action: b.dataset.a, note: $('#note', m).value, suspendReason: r.reason }); m.remove(); reports(status); } catch (e) { $('#e', m).textContent = e.message; } }));
  }

  async function content() {
    const [p, s] = await Promise.all([get('/admin/content/posts?limit=20'), get('/admin/content/stories?limit=20')]);
    const grid = (rows, type) => rows.length ? `<table><tr><th>Preview</th><th>Owner</th><th>Text</th><th>When</th><th></th></tr>${rows.map((x) => `<tr><td>${x.media ? `<img src="${esc(x.media)}" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:8px">` : ''}</td><td>@${esc(x.user?.username)}</td><td>${esc(x.caption || x.text || '')}</td><td>${date(x.createdAt)}</td><td><button class="b d" data-x="${type}:${x.id}">Remove</button></td></tr>`).join('')}</table>` : '<p class="mute">Nothing to show.</p>';
    main().innerHTML = `<h3>Public posts</h3>${grid(p, 'post')}<h3>Live public stories</h3>${grid(s, 'story')}<p class="mute">Private chats, followers-only and private stories are never listed here. Moderators only see a message when someone reports it.</p>`;
    document.querySelectorAll('[data-x]').forEach((b) => (b.onclick = async () => { const [t, id] = b.dataset.x.split(':'); const reason = prompt('Reason for removal'); if (!reason) return; try { await raw('DELETE', `/admin/content/${t}/${id}`, { reason }); content(); } catch (e) { alert(e.message); } }));
  }

  async function audit() {
    const d = await get('/admin/audit-logs?limit=100');
    main().innerHTML = `<table><tr><th>When</th><th>Action</th><th>Actor</th><th>Target</th><th>IP</th></tr>${d.items.map((a) => `<tr><td>${date(a.createdAt)}</td><td>${esc(a.action)}</td><td>${esc(a.actor?.username || '—')}</td><td>${esc(a.targetType || '')} ${esc(a.targetId || '')}</td><td>${esc(a.ip || '')}</td></tr>`).join('')}</table>`;
  }
  async function system() {
    const [h, s] = await Promise.all([get('/admin/system/health'), get('/admin/system/storage')]);
    const mb = (b) => (b / 1048576).toFixed(1) + ' MB';
    main().innerHTML = `<div class="cards"><div class="card"><b><span class="tag ${h.status === 'ok' ? 'ok' : 'bad'}">${esc(h.status)}</span></b><span>Overall</span></div><div class="card"><b>${h.db.ok ? h.db.ms + ' ms' : 'down'}</b><span>Database</span></div><div class="card"><b>${h.redis.ok ? (h.redis.ms ?? h.redis.mode) + (h.redis.ms != null ? ' ms' : '') : 'down'}</b><span>Redis</span></div>
      <div class="card"><b>${Math.round(h.uptimeSec / 60)} min</b><span>Uptime</span></div><div class="card"><b>${h.memoryMb} MB</b><span>Memory</span></div><div class="card"><b>${h.sockets}</b><span>Sockets</span></div></div>
      <h3>Media storage (${esc(s.driver)})</h3><div class="cards"><div class="card"><b>${fmt(s.attachments.count)}</b><span>Attachments</span></div><div class="card"><b>${mb(s.attachments.bytes)}</b><span>Used by chat media</span></div>${s.disk ? `<div class="card"><b>${mb(s.disk.freeBytes)}</b><span>Disk free</span></div>` : ''}</div>`;
  }

  // ───── own account / password ─────
  const pwForm = (forced) => `<form id="pw" class="card" style="max-width:420px;display:grid;gap:10px">
      <h3 style="margin:0">${forced ? 'Choose your own password' : 'Change password'}</h3>
      ${forced ? '<p class="mute" style="margin:0">You are signed in with the demo password. Set a personal one to continue.</p>' : ''}
      <label>Current password<br><input name="cur" type="password" autocomplete="current-password" required style="width:100%"></label>
      <label>New password<br><input name="n1" type="password" autocomplete="new-password" minlength="10" required style="width:100%"></label>
      <label>Repeat new password<br><input name="n2" type="password" autocomplete="new-password" minlength="10" required style="width:100%"></label>
      <span class="mute">At least 10 characters, with letters and a number. You will be signed out everywhere and sign in again.</span>
      <button class="b">Save password</button><div class="err" id="pwerr"></div></form>`;
  function bindPw(root) {
    root.querySelector('#pw').onsubmit = async (e) => {
      e.preventDefault(); const f = new FormData(e.target); const err = root.querySelector('#pwerr'); err.textContent = '';
      if (f.get('n1') !== f.get('n2')) { err.textContent = 'The new passwords do not match'; return; }
      const btn = e.target.querySelector('button'); btn.disabled = true;
      try { await post('/admin/me/password', { currentPassword: f.get('cur'), newPassword: f.get('n1') }); store.set('at', null); store.set('rt', null); document.querySelectorAll('.modal').forEach((m) => m.remove()); login('', 'Password changed. Sign in with your new password.'); }
      catch (x) { err.textContent = x.message; btn.disabled = false; }
    };
  }
  async function account() {
    const sec = await get('/admin/me/security');
    main().innerHTML = `<div class="card" style="max-width:420px;margin-bottom:12px"><h3 style="margin:0 0 6px">Your account</h3>${esc(sec.email)}<br><span class="mute">${esc(me.role)}</span>${sec.mustChangePassword ? '<p class="tag warn">Still using the demo password</p>' : ''}</div>${pwForm(false)}`;
    bindPw(main());
  }
  function forcePassword() { const m = modal(pwForm(true), false); bindPw(m); }

  async function start() {
    if (!store.get('at')) return login();
    try { me = await get('/users/me'); } catch { return login(); }
    if (!['ADMIN', 'MODERATOR'].includes(me.role)) { store.set('at', null); store.set('rt', null); return login('This account is not an administrator or moderator.'); }
    shell(); render();
    get('/admin/me/security').then((x) => { if (x.mustChangePassword) forcePassword(); }).catch(() => {});
  }
  start();
})();
