// 강사·관리자 콘솔(학생 목록·등록·강사 관리)과 보호자 대시보드, 학생 열어보기
const newProfile = (name) => ({ name, group: 'adult', services: { study: true, career: true }, school: '', note: '', teacherNote: '' });

async function openStudent(id, tab) {
  await flush(); dirty.clear();
  try {
    const r = await api('/api/students/' + id);
    loadData(r.data);
    state.viewAs = { id, name: r.user.name, track: r.user.track, teacher: r.teacher, managed: r.user.managed, shareCode: r.user.shareCode, parentToken: r.user.parentToken };
    state.ro = !r.canWrite; state.diagRound = undefined;
    if (!state.profile) state.profile = newProfile(r.user.name);
    state.profile.services = state.profile.services || { study: true, career: true };
    state.tab = state.ro ? 'report' : (tab || 'sdash'); state.sub = { plan: 'schedule', report: state.ro ? (isStudent() ? 'parent' : 'comp') : 'comp' }; tv = freshTv();
    render(); scrollTo(0, 0);
  } catch (e) { state.notice = e.message; render(); }
}
async function closeStudent() {
  await flush(); dirty.clear();
  state.viewAs = null; state.ro = false; loadData({}); tv = freshTv();
  state.tab = roleOf() === 'guardian' ? 'dash' : 'roster';
  roster.loaded = false; gdash.loaded = false; render(); scrollTo(0, 0);
}

const flagReasons = (l) => [l.flags.lowAtt && t('flag_lowatt'), l.flags.idle && t('flag_idle'), l.flags.validity && t('flag_validity'), l.flags.wellbeing && t('flag_wellbeing'), l.flags.ddaySoon && t('flag_dday', { n: l.goal.dday })].filter(Boolean);
const sum = (a) => a.reduce((x, y) => x + y, 0);
const ddayCell = (l) => (l.goal.dday === null ? '' : ` <span class="tag">${ddayText(l.goal.dday)}</span>`);

// ---------- 학생 목록 (강사/관리자) ----------
const roster = { learners: [], teachers: [], loaded: false, loading: false, q: '', teacher: '', track: '', watch: false, flag: '', cls: '', left: false, bulkMsg: '', bulkNote: '', sel: new Set(), err: '', summary: '', msg: '' };
async function loadRoster() {
  roster.loading = true;
  try { const r = await api('/api/dashboard?today=' + today()); roster.learners = r.learners; roster.teachers = r.teachers || []; roster.err = ''; } catch (e) { roster.err = e.message; }
  roster.loading = false; roster.loaded = true;
  if (['roster', 'classes', 'cafe'].includes(state.tab) && !state.viewAs) render();
}
function weeklySummary(list) {
  const n = list.length, w = list.filter((l) => l.status === 'watch');
  const avgMin = n ? Math.round(sum(list.map((l) => sum(l.week))) / n) : 0, avgCi = n ? (sum(list.map((l) => l.checkinsWeek)) / n).toFixed(1) : '0';
  return [t('ws_head', { date: today(), n, ok: n - w.length, w: w.length }), t('ws_avg', { min: avgMin, ci: avgCi }), w.length ? t('ws_watch', { names: w.map((l) => l.name).join(', ') }) : ''].filter(Boolean).join('\n');
}
// 개입(확인) 안내: 이유와 해야 할 일, 보낼 메시지 초안을 함께 보여준다
const iv = { open: null, text: '', msg: '' };
function interventions(l) {
  const out = [], nm = l.name;
  if (l.flags.wellbeing) out.push({ k: 'wb', sev: 4, tab: 'counsel', why: t('iv_wb_why'), todo: t('iv_wb_todo'), tpl: t('iv_wb_tpl', { name: nm }) });
  if (l.awaiting) out.push({ k: 'msg', sev: 3, tab: 'messages', why: t('iv_msg_why'), todo: t('iv_msg_todo'), tpl: '' });
  if (l.flags.ended && !l.snoozed) out.push({ k: 'ended', sev: 3, tab: 'input', ext: true, why: t('iv_ended_why', { d: l.endDate }), todo: t('iv_ended_todo'), tpl: t('iv_ended_tpl', { name: nm }) });
  if (l.flags.endSoon && !l.snoozed) out.push({ k: 'end', sev: 2, tab: 'input', ext: true, why: t('iv_end_why', { n: l.endDays, d: l.endDate }), todo: t('iv_end_todo'), tpl: t('iv_end_tpl', { name: nm, n: l.endDays }) });
  if (l.flags.idle && !l.snoozed) out.push({ k: 'idle', sev: 3, tab: 'sdash', why: t('iv_idle_why', { n: l.idleDays ?? '?' }), todo: t('iv_idle_todo'), tpl: t('iv_idle_tpl', { name: nm }) });
  if (l.flags.lowAtt && !l.snoozed) out.push({ k: 'att', sev: 2, tab: 'input', why: t('iv_att_why', { rate: l.attRate ?? '?' }), todo: t('iv_att_todo'), tpl: t('iv_att_tpl', { name: nm }) });
  if (l.flags.validity && !l.snoozed) out.push({ k: 'val', sev: 2, tab: 'tests', why: t('iv_val_why', { tests: (l.validityTests || []).map((id) => tx(id).name).join(', ') }), todo: t('iv_val_todo'), tpl: t('iv_val_tpl', { name: nm }) });
  if (l.flags.ddaySoon) out.push({ k: 'dday', sev: 1, tab: 'input', why: t('iv_dday_why', { n: l.goal.dday, label: l.goal.label || t('goal_title') }), todo: t('iv_dday_todo'), tpl: t('iv_dday_tpl', { name: nm, label: l.goal.label || t('goal_title'), n: l.goal.dday }) });
  return out.sort((a, b) => b.sev - a.sev);
}
iv.expand = iv.expand || new Set();
function ivCard() {
  const rows = roster.learners.filter((l) => l.enroll !== 'left').map((l) => [l, interventions(l)]).filter(([, a]) => a.length).sort((x, y) => y[1][0].sev - x[1][0].sev);
  if (!rows.length) return `<div class="ivnone">✅ ${t('iv_none')}${iv.msg ? ` <span class="sub">${esc(iv.msg)}</span>` : ''}</div>`;
  return `<section class="card ivcard"><div class="ivtop"><h2>${t('iv_title')} <span class="count">${rows.length}</span></h2></div><p class="sub">${t('iv_help')}</p>
    ${rows.map(([l, arr]) => `<details class="ivrow" data-ivd="${esc(l.id)}" ${iv.expand.has(l.id) || iv.open === l.id ? 'open' : ''}><summary><b>${esc(l.name)}</b>${l.className ? `<span class="sub">${esc(l.className)}</span>` : ''}<span class="ivtags">${arr.map((a) => `<span class="tag ${a.sev >= 3 ? 'weak' : ''}">${t('iv_' + a.k)}</span>`).join('')}</span><span class="chev" aria-hidden="true">›</span></summary>
      <div class="ivbody"><ul class="ivlist">${arr.map((a) => `<li>${esc(a.why)}<br><span class="sub"><b>${t('iv_todo')}</b> ${esc(a.todo)}</span></li>`).join('')}</ul>
      <div class="row"><button class="primary sm" data-ivopen="${esc(l.id)}:${arr[0].tab}">${t('iv_open')}</button><button class="sm" data-ivmsg="${esc(l.id)}">${t('iv_msg_btn')}</button>${arr.some((a) => a.ext) ? `<button class="sm" data-ivext="${esc(l.id)}:30">+${t('per_m', { n: 1 })} ${t('iv_extend')}</button><button class="sm" data-ivext="${esc(l.id)}:90">+${t('per_m', { n: 3 })} ${t('iv_extend')}</button>` : ''}${l.flags.ended ? `<button class="sm" data-ivleave="${esc(l.id)}" style="color:var(--crit)">${t('iv_leave')}</button>` : ''}${l.flags.idle || l.flags.validity || l.flags.lowAtt || l.flags.endSoon || l.flags.ended ? `<button class="sm" data-ivsnooze="${esc(l.id)}">${t('iv_snooze')}</button>` : ''}</div>
      ${iv.open === l.id ? `<div class="row"><textarea id="ivtext" rows="2" maxlength="500">${esc(iv.text)}</textarea></div><div class="row"><button class="primary sm" id="ivsend">${t('iv_send')}</button><button class="sm" id="ivcancel">${t('btn_cancel')}</button></div>` : ''}</div></details>`).join('')}
    ${iv.msg ? `<p class="sub">${esc(iv.msg)}</p>` : ''}</section>`;
}
function bindIv(app) {
  app.querySelectorAll('details[data-ivd]').forEach((d) => d.addEventListener('toggle', () => { d.open ? iv.expand.add(d.dataset.ivd) : iv.expand.delete(d.dataset.ivd); }));
  app.querySelectorAll('[data-ivopen]').forEach((b) => (b.onclick = () => { const [id, tab] = b.dataset.ivopen.split(':'); openStudent(id, tab); }));
  app.querySelectorAll('[data-ivmsg]').forEach((b) => (b.onclick = () => { const l = roster.learners.find((x) => x.id === b.dataset.ivmsg); iv.open = l.id; iv.text = (interventions(l).find((a) => a.tpl) || {}).tpl || ''; iv.msg = ''; render(); }));
  app.querySelectorAll('[data-ivext]').forEach((b) => (b.onclick = async () => { const [id, d] = b.dataset.ivext.split(':'); try { const r = await api(`/api/students/${id}/period`, { method: 'POST', body: { extendDays: +d, today: today() } }); iv.msg = t('iv_extended', { d: r.endDate }); } catch (e) { iv.msg = e.message; } roster.loaded = false; render(); }));
  app.querySelectorAll('[data-ivleave]').forEach((b) => (b.onclick = async () => { try { await api(`/api/students/${b.dataset.ivleave}/period`, { method: 'POST', body: { status: 'left', today: today() } }); iv.msg = t('iv_left_done'); } catch (e) { iv.msg = e.message; } roster.loaded = false; render(); }));
  app.querySelectorAll('[data-ivsnooze]').forEach((b) => (b.onclick = async () => { try { await api(`/api/students/${b.dataset.ivsnooze}/snooze`, { method: 'POST', body: { days: 3 } }); iv.msg = t('iv_snoozed'); } catch (e) { iv.msg = e.message; } roster.loaded = false; render(); }));
  if ($('#ivcancel')) $('#ivcancel').onclick = () => { iv.open = null; render(); };
  if ($('#ivsend')) $('#ivsend').onclick = async () => {
    const text = $('#ivtext').value.trim(); if (!text) return; $('#ivsend').disabled = true;
    try { await api(`/api/students/${iv.open}/messages`, { method: 'POST', body: { text } }); iv.msg = t('iv_sent'); iv.open = null; roster.loaded = false; } catch (e) { iv.msg = e.message; }
    render();
  };
}
// 처음 시작하는 관리자를 위한 안내
function quickStart() {
  const steps = [['qs1', 'account', !!state.org?.orgName], ['qs2', 'staff', false], ['qs3', 'register', false], ['qs4', 'register', false]];
  return `<div class="card callout"><h2>🚀 ${t('qs_title')}</h2><p class="sub">${t('qs_help')}</p>${steps.map(([k, tab, done], i) => `<div class="task ${done ? 'done' : ''}"><span><b>${i + 1}.</b> ${t(k)}</span><button data-qs="${tab}">${t('qs_go')}</button></div>`).join('')}</div>`;
}
const flagPass = (l) => !roster.flag || (roster.flag === 'msg' ? !!l.awaiting : roster.flag === 'dday' ? l.flags.ddaySoon : roster.flag === 'idle' ? l.flags.idle : roster.flag === 'end' ? l.flags.endSoon || l.flags.ended : true);
// 오늘 살펴볼 것: 클릭하면 해당 학생만 걸러서 본다
function todayTiles() {
  const L = roster.learners, n = { watch: L.filter((l) => l.status === 'watch').length, msg: L.filter((l) => l.awaiting).length, dday: L.filter((l) => l.flags.ddaySoon).length, idle: L.filter((l) => l.flags.idle).length, end: L.filter((l) => l.flags.endSoon || l.flags.ended).length };
  return `<div class="tiles" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">${[['watch', 'st_watch'], ['msg', 'flag_msg'], ['end', 'tile_end'], ['dday', 'tile_dday'], ['idle', 'flag_idle']].map(([k, lb]) => `<button class="tile ${roster.flag === k || (k === 'watch' && roster.watch) ? 'on' : ''}" data-flag="${k}"><b>${n[k]}</b>${t(lb)}</button>`).join('')}</div>`;
}
function renderRoster(app) {
  if (!roster.loaded && !roster.loading) loadRoster();
  const admin = roleOf() === 'admin', q = roster.q.trim().toLowerCase();
  const list = roster.learners.filter((l) => (!q || l.name.toLowerCase().includes(q)) && (!roster.track || (TRACK_IDS.includes(l.track) ? l.track : 'student') === roster.track) && (!roster.teacher || (roster.teacher === '_none' ? !l.teacher : l.teacher?.id === roster.teacher)) && (!roster.watch || l.status === 'watch') && flagPass(l) && (!roster.cls || (l.className || '') === (roster.cls === '_none' ? '' : roster.cls)) && (roster.left || l.enroll !== 'left'));
  const avatar = (n) => { const h = [...n].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 6; return `<span class="av av${h}" aria-hidden="true">${esc([...n.trim()][0] || '?')}</span>`; };
  const L = roster.learners, cnt = { watch: L.filter((l) => l.status === 'watch').length, msg: L.filter((l) => l.awaiting).length, end: L.filter((l) => l.flags.endSoon || l.flags.ended).length, dday: L.filter((l) => l.flags.ddaySoon).length, idle: L.filter((l) => l.flags.idle).length };
  const chip = (k, lb) => `<button class="sstat ${(k === 'watch' ? roster.watch : roster.flag === k) ? 'on' : ''} ${cnt[k] ? 'has' : ''}" data-flag="${k}"><b>${cnt[k]}</b> ${t(lb)}</button>`;
  const trkOf = (l) => (TRACK_IDS.includes(l.track) ? l.track : 'student'); // 트랙 배지(학생/성인/한국어)
  const rows = list.map((l) => `<div class="srow ${l.enroll === 'left' ? 'off' : ''}"><input type="checkbox" data-sel="${esc(l.id)}" ${roster.sel.has(l.id) ? 'checked' : ''} aria-label="${esc(l.name)}">
      ${avatar(l.name)}<div class="smain"><b>${esc(l.name)}</b>${l.managed ? ` <span class="tag">${t('managed')}</span>` : ''}<span class="tag trk-${esc(trkOf(l))} ${trkOf(l) !== 'student' ? 'strong' : ''}">${trackLabel(trkOf(l))}</span>${l.enroll === 'paused' ? ` <span class="tag">${t('en_paused')}</span>` : l.enroll === 'left' ? ` <span class="tag">${t('en_left')}</span>` : ''}
        <div class="sub">${[l.group && l.group !== 'adult' ? groupLabel(l.group) : '', l.className || '', admin && l.teacher ? l.teacher.name : ''].filter(Boolean).map((x) => esc(x)).join(' · ')}</div>
        <div class="stags">${l.awaiting ? `<span class="tag strong">${t('flag_msg')}</span>` : ''}${l.flags.ended ? `<span class="tag weak">${t('per_tag_ended')}</span>` : l.flags.endSoon ? `<span class="tag weak">${t('per_tag_soon', { n: l.endDays })}</span>` : ''}${l.nextSession && l.nextSession >= today() ? `<span class="tag">📅 ${esc(l.nextSession.slice(5))}</span>` : ''}</div></div>
      <div class="sgoal">${l.goal.label ? `<span>${esc(l.goal.label)}</span>` : `<span class="sub">-</span>`}${ddayCell(l)}</div>
      <div class="smet"><span title="${t('stat_streak')}">🔥 ${unit('unit_day', l.streak)}</span><span title="${t('last7')}">⏱ ${unit('unit_min', sum(l.week))}</span><span title="${t('roster_tasks')}">✓ ${l.doneCount}/${l.doneCount + l.openCount}</span></div>
      <span class="pill ${l.status}">${t('st_' + l.status)}</span><button class="primary sm" data-open="${esc(l.id)}">${t('btn_open')}</button></div>`).join('');
  const clsOpts = [...new Set(L.map((l) => l.className || ''))].filter((n) => n).sort();
  app.innerHTML = `<div class="pagehead"><div><h1>${t('roster_title')} <span class="count">${L.length}</span></h1><p class="sub">${t('roster_sub')}</p></div><div class="actions"><button class="primary" id="goreg">＋ ${t('tab_register')}</button></div></div>
    ${L.length ? ivCard() : ''}${admin && !L.length && roster.loaded ? quickStart() : ''}
    ${L.length ? `<div class="statstrip">${chip('watch', 'st_watch')}${chip('msg', 'flag_msg')}${chip('end', 'tile_end')}${chip('dday', 'tile_dday')}${chip('idle', 'flag_idle')}</div>` : ''}
    <div class="toolbar"><input type="search" id="rq" placeholder="🔎 ${t('roster_search')}" value="${esc(roster.q)}" aria-label="${t('roster_search')}">
      <select id="rtrk" aria-label="${t('reg_track')}"><option value="">${t('roster_track_all')}</option>${TRACK_IDS.map((k) => `<option value="${k}" ${roster.track === k ? 'selected' : ''}>${t(ROSTER_TRACK[k])}</option>`).join('')}</select>
      ${admin ? `<select id="rt" aria-label="${t('teacher_lbl')}"><option value="">${t('roster_all_teachers')}</option><option value="_none" ${roster.teacher === '_none' ? 'selected' : ''}>${t('unassigned')}</option>${roster.teachers.map((x) => `<option value="${esc(x.id)}" ${roster.teacher === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}
      <select id="rcls" aria-label="${t('cls_name')}"><option value="">${t('cls_all')}</option>${clsOpts.map((n) => `<option value="${esc(n)}" ${roster.cls === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <label class="chipbtn ${roster.left ? 'on' : ''}"><input type="checkbox" id="rleft" ${roster.left ? 'checked' : ''} hidden> ${t('cls_show_left')}</label>
      <details class="more"><summary>${t('more')}</summary><div class="morebody">
        <div class="row"><input type="text" id="lcode" maxlength="8" placeholder="${t('code_ph')}"><button id="lbtn">${t('btn_link')}</button></div><span class="sub" id="lmsg">${esc(roster.msg)}</span>
        <div class="row"><button id="wsum">${t('ws_btn')}</button><button id="rcsv">${t('csv_btn')}</button><button id="rreload">${t('btn_reload')}</button></div>
        ${roster.summary ? `<textarea id="wstext" rows="4" readonly>${esc(roster.summary)}</textarea><p class="sub" id="wscopy"></p>` : ''}</div></details></div>
    ${roster.err ? `<p class="sub">${esc(roster.err)}</p>` : ''}
    ${roster.loading && !L.length ? `<p class="sub">${t('loading')}</p>` : list.length ? `<div class="slist">${rows}</div>` : `<div class="empty"><div class="ei2">👥</div><p>${L.length ? t('roster_none_match') : t('roster_empty')}</p>${L.length ? '' : `<button class="primary" id="goreg2">＋ ${t('tab_register')}</button>`}</div>`}
    ${L.length ? `<details class="card fold2"${roster.sel.size ? ' open' : ''}><summary>${t('bm_title')}</summary><p class="sub">${t('bm_help', { n: roster.sel.size })}</p><textarea id="bmtext" rows="2" maxlength="500" placeholder="${t('msg_ph')}">${esc(roster.bulkMsg)}</textarea><div class="row"><button class="primary" id="bmsend">${t('bm_send')}</button><span class="sub" id="bmnote">${esc(roster.bulkNote)}</span></div></details>` : ''}`;
  $('#rq').oninput = (e) => { roster.q = e.target.value; const pos = e.target.selectionStart; render(); const el = $('#rq'); el.focus(); el.setSelectionRange(pos, pos); };
  if ($('#rt')) $('#rt').onchange = (e) => { roster.teacher = e.target.value; render(); };
  $('#rcls').onchange = (e) => { roster.cls = e.target.value; render(); };
  $('#rtrk').onchange = (e) => { roster.track = e.target.value; render(); };
  $('#rleft').onchange = (e) => { roster.left = e.target.checked; render(); };
  if ($('#goreg2')) $('#goreg2').onclick = () => { state.tab = 'register'; render(); };
  $('#goreg').onclick = () => { state.tab = 'register'; render(); scrollTo(0, 0); };
  bindIv(app);
  app.querySelectorAll('[data-qs]').forEach((b) => (b.onclick = () => { state.tab = b.dataset.qs; render(); }));
  app.querySelectorAll('[data-flag]').forEach((b) => (b.onclick = () => { if (b.dataset.flag === 'watch') { roster.watch = !roster.watch; } else roster.flag = roster.flag === b.dataset.flag ? '' : b.dataset.flag; render(); }));
  if ($('#bmsend')) $('#bmsend').onclick = async () => {
    const text = $('#bmtext').value.trim(), ids = [...roster.sel]; roster.bulkMsg = text;
    if (!text || !ids.length) { $('#bmnote').textContent = t('bm_need'); return; }
    $('#bmsend').disabled = true; let ok = 0;
    for (const id of ids) { try { await api(`/api/students/${id}/messages`, { method: 'POST', body: { text } }); ok++; } catch { /* 계속 */ } }
    roster.bulkNote = t('bm_done', { ok, n: ids.length }); if (ok === ids.length) roster.bulkMsg = ''; render();
  };
  $('#rreload').onclick = () => { roster.loaded = false; render(); };
  $('#rcsv').onclick = () => downloadCsv(`students-${today()}.csv`, [[t('csv_name'), t('csv_group'), t('csv_teacher'), t('csv_goal'), t('csv_dday'), t('csv_streak'), t('csv_week'), t('csv_done'), t('csv_total'), t('csv_checkin'), t('csv_status'), t('csv_reasons')],
    ...list.map((l) => [l.name, l.group ? groupLabel(l.group) : '', l.teacher?.name || '', l.goal.label, l.goal.dday ?? '', l.streak, sum(l.week), l.doneCount, l.doneCount + l.openCount, l.checkinsWeek, t('st_' + l.status), flagReasons(l).join(' / ')])]);
  $('#lbtn').onclick = async () => { try { const r = await api('/api/link', { method: 'POST', body: { code: $('#lcode').value } }); roster.msg = t('linked_ok', { name: r.name }); roster.loaded = false; } catch (e) { roster.msg = e.message; } render(); };
  $('#wsum').onclick = async () => {
    const pick = roster.sel.size ? list.filter((l) => roster.sel.has(l.id)) : list;
    roster.summary = weeklySummary(pick); render();
    try { await navigator.clipboard.writeText(roster.summary); $('#wscopy').textContent = t('ws_copied'); } catch { const el = $('#wstext'); if (el) { el.focus(); el.select(); } $('#wscopy').textContent = t('ws_copy_manual'); }
  };
  app.querySelectorAll('[data-sel]').forEach((c) => (c.onchange = () => { c.checked ? roster.sel.add(c.dataset.sel) : roster.sel.delete(c.dataset.sel); }));
  app.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => openStudent(b.dataset.open)));
}

// ---------- 학생 등록 ----------
let reg = { result: null, msg: '' };
function renderRegister(app) {
  const admin = roleOf() === 'admin';
  if (admin && !roster.loaded && !roster.loading) loadRoster();
  const F = (id, label, inner, full) => `<div class="field${full ? ' full' : ''}"><label for="${id}">${label}</label>${inner}</div>`;
  app.innerHTML = `<button id="regback" class="sm">← ${t('tab_roster')}</button>
    <div class="pagehead" style="margin-top:12px"><div><h1>${t('reg_title')}</h1><p class="sub">${t('reg_desc')}</p></div></div>
    <div class="card">
      <div class="fsec">${t('fs_basic')}</div>
      <div class="fgrid">
        ${F('rname', t('lbl_name'), `<input type="text" id="rname" maxlength="20" autofocus>`)}
        ${F('rtrk', t('reg_track'), `<select id="rtrk">${TRACK_IDS.map((k) => `<option value="${k}">${t(ROSTER_TRACK[k])}</option>`).join('')}</select>`)}
        <div class="field" id="f-rgroup"><label for="rgroup">${t('lbl_group')}</label><select id="rgroup">${['elementary', 'middle', 'high', 'college'].map((k) => `<option value="${k}" ${k === 'high' ? 'selected' : ''}>${groupLabel(k)}</option>`).join('')}</select></div>
        <div class="field" id="f-rschool"><label for="rschool">${t('lbl_school')}</label><input type="text" id="rschool" maxlength="40"></div>
        ${admin ? F('rteacher', t('in_teacher'), `<select id="rteacher"><option value="">${t('unassigned')}</option>${roster.teachers.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>`) : ''}
      </div>
      <div class="fgrid" id="sec-korean" hidden>
        ${F('rpurpose', t('adult_purpose'), `<select id="rpurpose">${KOREAN_PURPOSES.map((p) => `<option value="${p}">${purposeLabel(p)}</option>`).join('')}</select>`)}
        ${F('rtarget', t('adult_target'), `<select id="rtarget">${adultLevels().map((L) => `<option value="${L.id}" ${L.id === 't3' ? 'selected' : ''}>${L.label}</option>`).join('')}</select>`)}
      </div>
      <div class="fgrid" id="sec-adult" hidden>
        ${F('rfocus', t('ad_focus'), `<select id="rfocus">${ADULT_FOCUS.map((f) => `<option value="${f}">${focusLabel(f)}</option>`).join('')}</select>`)}
        ${F('rhours', t('ad_hours'), `<input type="number" id="rhours" min="1" max="40" value="5" style="max-width:110px">`)}
      </div>
      <div class="fsec">${t('fs_model')}</div>
      <div class="fgrid">${F('rorg', t('lbl_org'), `<select id="rorg"><option value="">${t('ot_none')}</option>${['language', 'academy', 'studyroom', 'studycafe', 'consultant', 'self'].map((k) => `<option value="${k}">${t('ot_' + k)}</option>`).join('')}</select>`, true)}</div>
      <div class="fsec">${t('fs_period')}</div>
      <div class="fgrid">${F('rstart', t('per_start'), `<input type="date" id="rstart" value="${today()}">`)}${F('rend', t('per_end'), `<input type="date" id="rend">`)}</div>
      <p class="fhint">${t('per_help')}</p>
      <div class="fsec">${t('sub_goal')}</div>
      <div class="fgrid">
        ${F('rgtype', t('gt_label'), `<select id="rgtype">${GOAL_TYPES.map((k) => `<option value="${k}">${t('gt_' + k)}</option>`).join('')}</select>`)}
        ${F('rgdate', t('goal_date'), `<input type="date" id="rgdate">`)}
        ${F('rglabel', t('gt_name'), `<input type="text" id="rglabel" maxlength="60" placeholder="${t('goal_label_ph')}">`, true)}
      </div>
      <div class="fsec">${t('fs_service')}</div>
      <label class="check"><input type="checkbox" id="rs1" checked> <span>${t('svc_study')}</span></label>
      <label class="check"><input type="checkbox" id="rs2" checked> <span>${t('svc_career')}</span></label>
      <div class="fsec">${t('fs_memo')}</div>
      ${F('rnote', t('lbl_note'), `<textarea id="rnote" rows="2" maxlength="200" placeholder="${t('reg_note')}"></textarea>`, true)}
      <p class="fhint">${t('reg_consent_note')}</p>
      <div class="row" style="margin-top:14px"><button class="primary" id="rsubmit">${t('reg_btn')}</button><span class="sub" id="rmsg">${esc(reg.msg)}</span></div></div>
    ${reg.result ? `<div class="card callout"><h2>✅ ${t('reg_done', { name: esc(reg.result.name) })}</h2><p>${t('reg_code')}: <b style="font-size:1.3em;letter-spacing:2px">${esc(reg.result.shareCode)}</b></p><p class="sub">${t('reg_code_help')}</p><button class="primary" id="ropen">${t('reg_continue')}</button> <button id="rlist">${t('reg_to_list')}</button></div>` : ''}
    <div class="card"><h2>${t('bulk_title')}</h2><p class="sub">${t('bulk_help')}</p>
      <textarea id="bulk" rows="5" placeholder="${t('bulk_example')}: Nguyen Mai,high,Lê Quý Đôn,SAT 1400,2027-03-01">${esc(reg.bulk || '')}</textarea>
      <button id="bprev">${t('bulk_preview')}</button> <button class="primary" id="bgo">${t('bulk_go')}</button> <span class="sub" id="bmsg">${esc(reg.bmsg || '')}</span>
      ${reg.codes ? `<p><b>${t('bulk_done', { n: reg.codes.length })}</b> <button id="bcsv">${t('bulk_codes')}</button></p>` : ''}</div>`;
  const syncTrackFields = () => { // 고른 트랙에 맞는 입력만 보여 준다(학생: 학교급 / 성인: 분야·시간 / 한국어: 목적·목표 급수)
    const tr = $('#rtrk').value;
    $('#f-rgroup').hidden = tr !== 'student';
    $('#f-rschool').hidden = tr !== 'student';
    $('#sec-korean').hidden = tr !== 'korean';
    $('#sec-adult').hidden = tr !== 'adult';
  };
  $('#rtrk').onchange = syncTrackFields; syncTrackFields();
  $('#rsubmit').onclick = async () => {
    const name = $('#rname').value.trim(); if (!name) { $('#rmsg').textContent = t('reg_need_name'); return; }
    $('#rsubmit').disabled = true;
    const tr = $('#rtrk').value;
    try {
      const r = await api('/api/students', { method: 'POST', body: { name, track: tr, group: tr === 'student' ? $('#rgroup').value : 'adult', school: $('#rschool').value, note: $('#rnote').value, goalType: $('#rgtype').value, goalLabel: $('#rglabel').value, goalDate: $('#rgdate').value, orgType: $('#rorg').value, startDate: $('#rstart').value, endDate: $('#rend').value, services: { study: $('#rs1').checked, career: $('#rs2').checked }, teacherId: $('#rteacher')?.value || '', purpose: $('#rpurpose')?.value, targetLevel: $('#rtarget')?.value, focus: $('#rfocus')?.value, weeklyHours: +($('#rhours')?.value || 5) } });
      reg = { result: { id: r.id, name, shareCode: r.shareCode }, msg: '' }; roster.loaded = false; render();
    } catch (e) { $('#rmsg').textContent = e.message; $('#rsubmit').disabled = false; }
  };
  $('#regback').onclick = () => { state.tab = 'roster'; roster.loaded = false; render(); };
  if ($('#ropen')) $('#ropen').onclick = () => openStudent(reg.result.id, 'input');
  if ($('#rlist')) $('#rlist').onclick = () => { reg.result = null; state.tab = 'roster'; render(); };
  const parseBulk = () => $('#bulk').value.split(/\r?\n/).map((l) => l.split(/[,\t]/).map((x) => x.trim())).filter((c) => c[0]).map((c) => ({ name: c[0].slice(0, 20), group: Object.keys(GROUPS).includes(c[1]) ? c[1] : 'high', school: c[2] || '', goalLabel: c[3] || '', goalDate: /^\d{4}-\d{2}-\d{2}$/.test(c[4] || '') ? c[4] : '' })).slice(0, 200);
  $('#bprev').onclick = () => { reg.bulk = $('#bulk').value; $('#bmsg').textContent = parseBulk().map((r) => `${r.name}(${groupLabel(r.group)})`).join(', '); };
  $('#bgo').onclick = async () => {
    const rows = parseBulk(); if (!rows.length) return;
    $('#bgo').disabled = true; const codes = []; let err = '';
    for (const r of rows) {
      try { const x = await api('/api/students', { method: 'POST', body: { ...r, goalType: r.goalLabel ? 'career' : 'general', services: { study: true, career: true }, teacherId: $('#rteacher')?.value || '' } }); codes.push([r.name, x.shareCode]); } catch (e) { err = e.message; break; }
    }
    reg.codes = codes; reg.bulk = ''; reg.bmsg = err; roster.loaded = false; render();
  };
  if ($('#bcsv')) $('#bcsv').onclick = () => downloadCsv('codes.csv', [['name', 'code'], ...reg.codes]);
}

// ---------- 강사 관리 (관리자) ----------
const stf = { list: [], loaded: false, loading: false, edit: null, msg: '', del: null };
const afind = { q: '', list: null, msg: '' };
async function loadStaff() {
  stf.loading = true;
  try { stf.list = (await api('/api/staff')).staff; stf.msg = ''; } catch (e) { stf.msg = e.message; }
  stf.loading = false; stf.loaded = true; if (state.tab === 'staff') render();
}
function renderStaffMgmt(app) {
  if (!stf.loaded && !stf.loading) loadStaff();
  const e = stf.edit; // null | 'new' | staff object
  app.innerHTML = `<div class="card"><h2>${t('staff_title')}</h2><p class="sub">${t('staff_desc')}</p>
      ${stf.list.map((s) => `<div class="task"><span><b>${esc(s.name)}</b> <span class="tag">${t('role_' + s.role)}</span><br><span class="sub">${esc(s.email)}${s.students !== null ? ` · ${t('staff_students', { n: s.students })}` : ''}</span></span>
        ${stf.del === s.id ? `<button data-delok="${esc(s.id)}" style="color:#d33">${t('staff_del_confirm')}</button><button data-delno>${t('btn_cancel')}</button>` : `<button data-edit="${esc(s.id)}">${t('btn_edit')}</button><button data-del="${esc(s.id)}" style="color:#d33">${t('btn_delete_item')}</button>`}</div>`).join('') || `<p class="sub">${t('loading')}</p>`}
      <button class="primary" id="snew">${t('staff_add')}</button> <span class="sub">${esc(stf.msg)}</span></div>
    ${e ? `<div class="card"><h2>${e === 'new' ? t('staff_add') : t('btn_edit')}</h2>
      <input type="text" id="sfname" maxlength="20" placeholder="${t('name_ph')}" value="${e === 'new' ? '' : esc(e.name)}">
      ${e === 'new' ? `<div class="row"><input type="text" id="sfemail" placeholder="${t('email_ph')}"></div>` : `<p class="sub">${esc(e.email)}</p>`}
      <div class="row"><input type="password" id="sfpw" placeholder="${e === 'new' ? t('pw_new_ph') : t('staff_pw_reset')}" autocomplete="new-password"></div>
      <div class="row"><select id="sfrole"><option value="teacher" ${e !== 'new' && e.role === 'teacher' ? 'selected' : ''}>${t('role_teacher')}</option><option value="admin" ${e !== 'new' && e.role === 'admin' ? 'selected' : ''}>${t('role_admin')}</option></select></div>
      <button class="primary" id="sfsave">${t('btn_save')}</button> <button id="sfcancel">${t('btn_cancel')}</button></div>` : ''}
    <div class="card"><h2>${t('acct_find_title')}</h2>
      <div class="row"><input type="text" id="afq" maxlength="40" placeholder="${t('acct_find_ph')}" value="${esc(afind.q)}"><button id="afgo">${t('acct_find_btn')}</button></div>
      ${afind.list === null ? '' : afind.list.length ? afind.list.map((x) => `<div class="task"><span><b>${esc(x.name)}</b> <span class="tag">${t('role_' + x.role)}</span><br><span class="sub">${esc(x.email)}</span></span><button data-rc="${esc(x.id)}">${t('reset_issue')}</button></div>`).join('') : `<p class="sub">${t('acct_none')}</p>`}
      <p id="afmsg">${esc(afind.msg)}</p></div>`;
  $('#snew').onclick = () => { stf.edit = 'new'; render(); };
  $('#afgo').onclick = async () => { afind.q = $('#afq').value; afind.msg = ''; try { afind.list = (await api('/api/accounts?q=' + encodeURIComponent(afind.q))).accounts; } catch (er) { afind.list = null; afind.msg = er.message; } render(); };
  app.querySelectorAll('[data-rc]').forEach((b2) => (b2.onclick = async () => { try { const r = await api(`/api/users/${b2.dataset.rc}/reset-code`, { method: 'POST' }); afind.msg = t('reset_issued', { name: r.name, code: r.code }); } catch (er) { afind.msg = er.message; } render(); }));
  app.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => { stf.edit = stf.list.find((s) => s.id === b.dataset.edit); render(); }));
  app.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { stf.del = b.dataset.del; render(); }));
  app.querySelectorAll('[data-delno]').forEach((b) => (b.onclick = () => { stf.del = null; render(); }));
  app.querySelectorAll('[data-delok]').forEach((b) => (b.onclick = async () => { try { await api('/api/staff/' + b.dataset.delok, { method: 'DELETE' }); stf.msg = ''; } catch (er) { stf.msg = er.message; } stf.del = null; stf.loaded = false; render(); }));
  if (e) {
    $('#sfcancel').onclick = () => { stf.edit = null; render(); };
    $('#sfsave').onclick = async () => {
      try {
        if (e === 'new') await api('/api/staff', { method: 'POST', body: { name: $('#sfname').value, email: $('#sfemail').value, password: $('#sfpw').value, role: $('#sfrole').value } });
        else await api('/api/staff/' + e.id, { method: 'PUT', body: { name: $('#sfname').value, role: $('#sfrole').value, ...($('#sfpw').value ? { password: $('#sfpw').value } : {}) } });
        stf.edit = null; stf.msg = t('saved'); stf.loaded = false; render();
      } catch (er) { stf.msg = er.message; render(); }
    };
  }
}

// ---------- 보호자 대시보드 ----------
const gdash = { learners: [], loaded: false, loading: false, err: '', msg: '' };
async function loadGdash() {
  gdash.loading = true;
  try { gdash.learners = (await api('/api/dashboard?today=' + today())).learners; gdash.err = ''; } catch (e) { gdash.err = e.message; }
  gdash.loading = false; gdash.loaded = true; if (state.tab === 'dash' && !state.viewAs) render();
}
function renderDash(app) {
  if (!gdash.loaded && !gdash.loading) loadGdash();
  app.innerHTML = `<div class="card"><h2>${t('dash_link_title')}</h2><div class="row"><input type="text" id="code" maxlength="8" placeholder="${t('code_ph')}"><button class="primary" id="link">${t('btn_link')}</button></div><p class="sub" id="dmsg">${esc(gdash.msg)}</p></div>
    ${gdash.err ? `<p class="sub">${esc(gdash.err)}</p>` : ''}${gdash.loading && !gdash.learners.length ? `<p class="sub">${t('loading')}</p>` : ''}
    ${!gdash.loading && !gdash.learners.length && !gdash.err ? `<p class="sub">${t('dash_empty')}</p>` : ''}
    ${gdash.learners.map((l) => {
      const max = Math.max(60, ...l.week), days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return C().days[d.getDay()]; });
      const avg = l.quiz.length ? Math.round(l.quiz.reduce((a, q) => a + q.score / q.total, 0) / l.quiz.length * 100) : null;
      return `<div class="card"><h2>${esc(l.name)} <span class="sub">${l.group ? esc(groupLabel(l.group)) : ''}</span>${ddayCell(l)}</h2>
        <div class="stats"><div><b>${unit('unit_day', l.streak)}</b><span class="sub">${t('stat_streak')}</span></div><div><b>${unit('unit_min', l.today)}</b><span class="sub">${t('today_short')}</span></div><div><b>${unit('unit_min', sum(l.week))}</b><span class="sub">${t('last7')}</span></div></div>
        <div class="week" style="margin-top:12px">${l.week.map((m, i) => `<div><i style="height:${m / max * 80}px"></i>${days[i]}<br>${m}</div>`).join('')}</div>
        <p>${t('goals_line', { d: l.doneCount, o: l.openCount })}${l.goal.label ? ` · ${esc(l.goal.label)}` : ''}</p>${l.openTasks.length ? `<ul>${l.openTasks.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        <p>${t('riasec_line')} ${l.riasec.length ? l.riasec.map((ty) => `<span class="tag">${esc(R()[ty].name)}</span>`).join('') : `<span class="sub">${t('not_tested')}</span>`}</p>
        <p>${t('deep_title')}: ${Object.keys(l.deep || {}).length ? Object.entries(l.deep).map(([id, r]) => `<span class="tag">${esc(tx(id).name)} · ${esc(describeTest(id, r).headline)}</span>`).join('') : `<span class="sub">${t('deep_none')}</span>`}</p>
        <p>${t('ex_title')}: ${(l.exam || []).length ? l.exam.map((r) => `<span class="tag">${esc(dSubj(r.subject).label)} · ${esc(r.reached ? dGrade(r.reached) : '-')}${r.rootGap ? ' / ' + esc(examGapText(r.rootGap)) : ''}</span>`).join('') : `<span class="sub">${t('ex_no_history')}</span>`}</p>
        <p>${t('kl_title')}: ${(l.klt || []).length ? l.klt.map((r) => `<span class="tag">${esc(typeof kLevelText === 'function' ? kLevelText(r.level) : r.level)}</span>`).join('') : `<span class="sub">${t('kl_no_history')}</span>`}</p>
        <p>${t('quiz_avg')} ${avg === null ? `<span class="sub">${t('no_record')}</span>` : unit('score_pt', avg)}</p>
        <button class="primary" data-open="${esc(l.id)}">${t('btn_open_report')}</button> <button data-u="${esc(l.id)}">${t('btn_unlink')}</button></div>`;
    }).join('')}`;
  $('#link').onclick = async () => { try { const r = await api('/api/link', { method: 'POST', body: { code: $('#code').value } }); gdash.msg = t('linked_ok', { name: r.name }); gdash.loaded = false; } catch (e) { gdash.msg = e.message; } render(); };
  app.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => openStudent(b.dataset.open)));
  app.querySelectorAll('[data-u]').forEach((b) => (b.onclick = async () => { if (confirm(t('confirm_unlink'))) { await api('/api/unlink', { method: 'POST', body: { id: b.dataset.u } }); gdash.loaded = false; render(); } }));
}
