// 계통 진단고사 화면: ①학년·과목 선택 ②적응형 응시(실시간 추적) ③자동 진단 리포트
// 채점·판정은 서버(/api/diag/*)가 한다. 로그인 전(체험)에는 브라우저에서 같은 엔진(public/diag-engine.js)으로 계산한다.
let ex = { mode: 'home', grade: '', picks: { kor: true, eng: true, math: true, sci: false, soc: false }, queue: [], at: 0, session: null, question: null, feedback: null, trail: [], records: [], local: false, detail: null, msg: '' };

const DIAG_CUR = () => DIAG_DATA.curriculum;
const dnode = (id) => DIAG_CUR().node(id);
const dGrade = (g) => DIAG_CUR().gradeLabel(g);
const dSubj = (s) => DIAG_CUR().subjects[s] || { label: s, strands: {} };
const dStrand = (s, st) => (dSubj(s).strands || {})[st] || st;
const examHistory = () => (Array.isArray(state.exam) ? state.exam : []).filter((r) => r && r.subject); // 서버·체험 모드 모두에서 빈 항목은 무시
const examLatest = (s) => examHistory().filter((r) => r.subject === s).slice(-1)[0] || null;
const examLearnerId = () => (state.viewAs ? state.viewAs.id : undefined);
const examGapText = (id) => { const n = id ? dnode(id) : null; return n ? `${dGrade(n.grade)} ${n.unit}` : ''; }; // 단원 id → '초5 약분과 통분'
const examCanWrite = () => !state.ro;
const exGradeDefault = () => state.profile?.grade || ({ elementary: 'e1', middle: 'm1', high: 'h1', college: 'h1', adult: 'h1' })[state.profile?.group] || 'm1';

// 진단 결과 한 줄 요약(보고서·대시보드 공용)
function examHeadline(rec) {
  if (!rec) return '';
  const gap = rec.rootGap ? dnode(rec.rootGap) : null;
  return `${t('ex_reached')} ${rec.reached ? dGrade(rec.reached) : t('ex_not_reached')} · ${gap ? `${t('ex_gap')} ${dGrade(gap.grade)} ${gap.unit}` : t('ex_no_gap')}`;
}
const examLine = (rec) => (rec ? `${dSubj(rec.subject).label} ${examHeadline(rec)}` : '');

// ---------- 화면 ----------
function renderExam(app) {
  if (ex.mode === 'take') return renderExamTake(app);
  if (ex.mode === 'result') return renderExamResult(app);
  if (ex.mode === 'detail' && ex.detail) return renderExamDetail(app, ex.detail);
  if (!ex.grade) ex.grade = exGradeDefault();
  const cur = DIAG_CUR();
  const picked = cur.subjectIds.filter((s) => ex.picks[s]);
  const est = picked.length * 14;
  const history = [...examHistory()].reverse(); // 최신순
  const latest = cur.subjectIds.map((s) => examLatest(s)).filter(Boolean);
  app.innerHTML = `<div class="card"><h2>${t('kl_entry_title')}</h2><p class="sub">${t('kl_entry_desc')}</p>
      <div class="actions"><button class="primary" id="klgo">${t('kl_entry_btn')}</button><span class="sub">${t('kl_questions')}</span></div></div>
    <div class="card"><h2>${t('ex_title')}</h2><p class="sub">${t('ex_sub')}</p>
      <div class="row"><label for="exgrade">${t('ex_grade_lbl')}</label><select id="exgrade">${cur.grades.map((g) => `<option value="${g.id}" ${g.id === ex.grade ? 'selected' : ''}>${g.label}</option>`).join('')}</select></div>
      <div class="row"><b>${t('ex_basic')}</b><span class="sub">${['kor', 'eng', 'math'].map((s) => cur.subjects[s].label).join(' · ')}</span></div>
      <div class="chips">${cur.subjectIds.map((s) => `<button type="button" class="chipbtn ${ex.picks[s] ? 'on' : ''}" data-sub="${s}">${cur.subjects[s].label}${cur.subjects[s].required ? '' : ' · ' + t('ex_opt')}</button>`).join('')}</div>
      <p class="sub">${t('ex_opt_note')}</p>
      <p class="sub">${t('ex_questions', { n: est })}</p>
      <button class="primary" id="exstart" ${picked.length ? '' : 'disabled'}>${t('ex_start')}</button> <span class="sub" id="exmsg">${esc(ex.msg)}</span>
      ${!state.token ? `<p class="sub">${t('ex_local_note')}</p>` : ''}</div>
    ${latest.length ? `<div class="card"><h2>${t('ex_summary')}</h2>${latest.map((r) => `<div class="kv"><span>${esc(examLine(r))}</span><button class="sub" data-h="${history.indexOf(r)}">${t('ex_detail')}</button></div>`).join('')}</div>` : ''}
    <div class="card"><h2>${t('ex_history')}</h2>${history.length ? history.slice(0, 12).map((r, i) => `<div class="kv"><span>${esc(r.date)} · ${esc(examLine(r))}</span><button class="sub" data-h="${i}">${t('ex_detail')}</button></div>`).join('') : `<p class="sub">${t('ex_no_history')}</p>`}</div>`;
  $('#exgrade').onchange = (e) => { ex.grade = e.target.value; };
  if ($('#klgo')) $('#klgo').onclick = () => { state.tab = 'klt'; render(); scrollTo(0, 0); };
  app.querySelectorAll('[data-sub]').forEach((b) => (b.onclick = () => { ex.picks[b.dataset.sub] = !ex.picks[b.dataset.sub]; render(); }));
  $('#exstart').onclick = () => examStart(picked);
  app.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => {
    const rec = history[+b.dataset.h];
    if (rec) { ex.detail = rec; ex.mode = 'detail'; render(); scrollTo(0, 0); }
  }));
}

// ---------- 응시 ----------
async function examStart(subjects) {
  if (!subjects.length) { ex.msg = t('ex_need_subject'); render(); return; }
  ex.queue = subjects.slice(); ex.at = 0; ex.records = []; ex.trail = []; ex.local = false; ex.msg = '';
  if (state.profile && state.profile.grade !== ex.grade && examCanWrite()) { state.profile = { ...state.profile, grade: ex.grade }; save('profile'); } // 다음 진단 때 학년 자동 선택
  await examBeginSubject();
}

async function examBeginSubject() {
  const subject = ex.queue[ex.at];
  ex.feedback = null; ex.trail = []; ex.session = null; ex.question = null; ex.pending = null;
  if (!state.token) { // 체험(비로그인): 브라우저에서 같은 엔진으로 계산
    ex.local = true;
    const out = DiagEngine.start({ curriculum: DIAG_CUR(), bank: DIAG_DATA.bank, subject, startGrade: ex.grade });
    ex.state = out.state; ex.session = { subject, startGrade: ex.grade, asked: 0, max: out.state.cfg.maxQuestions };
    ex.question = exDecoQ(out.question); ex.mode = 'take'; render(); scrollTo(0, 0); return;
  }
  try {
    const r = await api('/api/diag/start', { method: 'POST', body: { subject, startGrade: ex.grade, learnerId: examLearnerId() } });
    ex.session = r.session; ex.question = exDecoQ(r.question); ex.mode = 'take'; render(); scrollTo(0, 0);
  } catch (e) { ex.msg = e.message; ex.mode = 'home'; render(); }
}

// 문항에 단원 정보를 붙인다(서버 응답과 브라우저 계산 결과를 같은 모양으로)
function exDecoQ(q) {
  if (!q) return null;
  const n = dnode(q.nodeId) || {};
  return { ...q, unit: n.unit || '', label: n.label || '', grade: n.grade || '', gradeLabel: dGrade(n.grade), strand: n.strand || '', strandLabel: dStrand(n.subject, n.strand) };
}

function exDecorate(decided) {
  if (!decided) return null;
  const n = dnode(decided.nodeId) || {};
  return { nodeId: decided.nodeId, status: decided.status, unit: decided.unit || n.unit, gradeLabel: decided.gradeLabel || dGrade(n.grade), strandLabel: decided.strandLabel || dStrand(n.subject || ex.session?.subject, n.strand) };
}

async function examPick(choice) {
  if (!ex.question) return;
  const q = ex.question, picked = choice;
  let out;
  if (ex.local) {
    const r = DiagEngine.answer(ex.state, picked, { curriculum: DIAG_CUR(), bank: DIAG_DATA.bank });
    ex.state = r.state;
    out = { question: exDecoQ(r.question), feedback: r.feedback, decided: exDecorate(r.decided), done: !r.question, result: r.question ? null : DiagEngine.result(r.state, { curriculum: DIAG_CUR() }) };
    if (out.result) out.record = DiagEngine.toRecord(out.result, { date: today(), at: new Date().toISOString(), id: 'local-' + Date.now() });
    out.session = { ...ex.session, asked: r.state.asked };
  } else {
    try {
      out = await api('/api/diag/answer', { method: 'POST', body: { sessionId: ex.session.id, choice: picked } });
      out.question = exDecoQ(out.question);
    }
    catch (e) { ex.msg = e.message; render(); return; }
  }
  ex.session = out.session || ex.session;
  ex.feedback = { ...out.feedback, picked, question: q, decided: out.decided ? exDecorate(out.decided) : null };
  if (out.decided) ex.trail.push(exDecorate(out.decided));
  ex.pending = out.question || null; // '다음 문항'을 누를 때 화면에 올린다(방금 푼 문항과 해설을 함께 보여 주기 위해)
  if (out.done) { ex.records.push(out.record || null); ex.doneResult = out.result; examRefresh(); }
  render(); scrollTo(0, 0);
}

// 서버에 저장된 진단 기록을 다시 받아온다(강사가 학생을 열어 둔 경우 그 학생 기준)
async function examRefresh() {
  if (!state.token) return;
  const id = examLearnerId();
  try {
    const r = await api('/api/diag/results' + (id ? `?learnerId=${encodeURIComponent(id)}` : ''));
    state.exam = (r.exam || []).slice().reverse();
  } catch { /* 기록 갱신 실패는 응시 결과 화면에 영향 없음 */ }
}

function renderExamTake(app) {
  const s = ex.session || {}, q = ex.question, fb = ex.feedback;
  const subject = s.subject || ex.queue[ex.at];
  const meta = q ? `${dGrade(q.grade)} ${q.unit}` : '';
  const pct = s.max ? Math.round(((s.asked || 0) / s.max) * 100) : 0;
  const trail = ex.trail.slice(-6).map((d) => `<span class="tag ${d.status === 'pass' ? 'strong' : 'weak'}">${esc(d.gradeLabel)} ${esc(d.unit)} ${d.status === 'pass' ? '✓' : '✕'}</span>`).join('');
  app.innerHTML = `<div class="card"><div class="row"><b>${esc(dSubj(subject).label)}</b><span class="sub">${q ? `${t('ex_tracking')}: ${esc(meta)}` : t('ex_subject_done', { subject: dSubj(subject).label })}</span><span class="sub" style="margin-left:auto">${t('ex_progress', { a: s.asked || 0, b: s.max || 0 })}</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    ${q ? `<p class="sub" style="margin-top:12px">${t('ex_q_num', { i: q.number })} · ${esc(dStrand(subject, q.strand))}</p>
      <h2 style="margin:6px 0 14px">${esc(q.q)}</h2>
      ${q.choices.map((c, i) => `<button class="choice ${fb ? (i === fb.picked ? (fb.correct ? 'on' : '') : '') : ''}" data-k="${i}" ${fb ? 'disabled' : ''}>${'①②③④'[i]} ${esc(c)}</button>`).join('')}` : ''}
    ${fb ? `<div class="callout ${fb.correct ? '' : 'warn'}" style="border-radius:14px;padding:12px 14px;margin-top:14px"><b>${fb.correct ? '✅ ' + t('ex_correct') : '🔎 ' + t('ex_wrong')}</b>
      <p class="sub" style="margin:6px 0">${esc(fb.explain || '')}</p>
      ${fb.decided ? `<p class="sub" style="margin:0">${esc(fb.decided.gradeLabel)} ${esc(fb.decided.unit)} — ${fb.decided.status === 'pass' ? t('ex_pass') : t('ex_need')}</p>` : ''}</div>` : ''}
    ${trail ? `<div style="margin-top:12px" class="sub">${t('ex_tracking')}: </div><div class="chips">${trail}</div>` : ''}
    <div class="actions" style="margin-top:14px">${fb ? (ex.pending ? `<button class="primary" id="exnext">${t('ex_next_q')}</button>` : `<button class="primary" id="exdone">${ex.at + 1 < ex.queue.length ? t('ex_next_subject', { subject: dSubj(ex.queue[ex.at + 1]).label }) : t('ex_show_result')}</button>`) : ''}<button id="exquit">${t('ex_back')}</button>${ex.msg ? `<span class="sub">${esc(ex.msg)}</span>` : ''}</div></div>`;
  app.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => examPick(+b.dataset.k)));
  if ($('#exnext')) $('#exnext').onclick = () => { ex.question = ex.pending; ex.pending = null; ex.feedback = null; render(); scrollTo(0, 0); };
  if ($('#exdone')) $('#exdone').onclick = () => {
    ex.feedback = null;
    if (ex.at + 1 < ex.queue.length) { ex.at += 1; examBeginSubject(); return; }
    ex.mode = 'result'; render(); scrollTo(0, 0);
  };
  $('#exquit').onclick = () => { ex.mode = 'home'; ex.feedback = null; ex.question = null; render(); scrollTo(0, 0); };
}

// ---------- 결과 ----------
function examLadder(rec, strandId) {
  const cur = DIAG_CUR();
  const st = (rec.strands || []).find((x) => x.id === strandId) || {};
  const gapIdx = st.gap ? cur.gradeIndexOf((dnode(st.gap) || {}).grade) : -1;
  const reachedIdx = st.reached ? cur.gradeIndexOf(st.reached) : -1;
  const failGrades = new Set((rec.fails || []).filter((id) => (dnode(id) || {}).strand === strandId).map((id) => dnode(id).grade));
  return `<div class="row" style="align-items:center;gap:10px"><span class="sub" style="width:74px;flex:none">${esc(dStrand(rec.subject, strandId))}</span>
    <div class="ladder">${cur.grades.map((g, i) => {
    const cls = i === gapIdx ? 'gap' : failGrades.has(g.id) ? 'fail' : i <= reachedIdx ? 'pass' : 'todo';
    return `<i class="${cls}" title="${g.label}"></i>`;
  }).join('')}</div></div>`;
}

function examRecordCard(rec, { compact } = {}) {
  const cur = DIAG_CUR(), subj = dSubj(rec.subject);
  const gap = rec.rootGap ? dnode(rec.rootGap) : null;
  const plan = (rec.recommendations || []).map((id) => dnode(id)).filter(Boolean);
  const strandIds = (rec.strands || []).map((s) => s.id);
  return `<div class="card"><h2>${esc(subj.label)} <span class="sub">${esc(rec.date || '')}${rec.startGrade ? ` · ${t('ex_grade_lbl')} ${esc(dGrade(rec.startGrade))}` : ''}</span></h2>
    <div class="tiles">
      <div class="tile"><b>${esc(rec.reached ? dGrade(rec.reached) : '-')}</b><span class="sub">${t('ex_reached')}</span></div>
      <div class="tile ${gap ? '' : 'ok'}"><b>${esc(gap ? `${dGrade(gap.grade)} ${gap.unit}` : t('ex_no_gap'))}</b><span class="sub">${t('ex_gap')}</span></div>
      <div class="tile"><b>${plan.length}</b><span class="sub">${t('ex_need')}</span></div>
    </div>
    <p class="sub">${t('ex_asked_n', { n: rec.asked || 0 })}${rec.asked ? ' · ' + t('ex_accuracy', { n: Math.round(((rec.correct || 0) / rec.asked) * 100) }) : ''}${rec.truncated ? ' · ' + t('ex_truncated') : ''}</p>
    <div style="margin:12px 0 4px">${strandIds.map((id) => examLadder(rec, id)).join('')}</div>
    <div class="row sub" style="gap:14px"><span><i class="lg pass"></i> ${t('ex_legend_pass')}</span><span><i class="lg gap"></i> ${t('ex_legend_gap')}</span><span><i class="lg fail"></i> ${t('ex_legend_fail')}</span><span><i class="lg todo"></i> ${t('ex_legend_todo')}</span></div>
    ${(rec.breakPoints || []).length ? `<table class="rtbl" style="margin-top:10px"><tbody>${rec.breakPoints.map((id) => { const n = dnode(id); if (!n) return ''; return `<tr><td class="k">${esc(dGrade(n.grade))} · ${esc(dStrand(rec.subject, n.strand))}</td><td>${esc(n.unit)} <span class="tag weak">${t('ex_root_gap')}</span><br><span class="sub">${esc(n.label)}</span></td></tr>`; }).join('')}</tbody></table>` : ''}
    ${compact ? '' : (plan.length ? `<h3 style="margin:18px 0 6px">${t('ex_plan_title')}</h3><p class="sub">${t('ex_plan_note')}</p><ol class="planlist">${plan.map((n, i) => `<li><b>${esc(dGrade(n.grade))} ${esc(n.unit)}</b> <span class="tag ${i === 0 ? 'weak' : ''}">${i === 0 ? t('ex_gap') : t('ex_bridge')} ${i + 1}</span><br><span class="sub">${esc(n.guide)}</span></li>`).join('')}</ol>
      ${examCanWrite() ? `<div class="actions"><button class="primary" data-add="${esc(rec.subject)}" data-key="${esc(rec.id || rec.date)}">${t('ex_add_tasks')}</button></div>` : ''}` : `<p class="sub">${t('ex_no_gap')}</p>`)}</div>`;
}

function examBindAdd(app, rec) {
  const btn = [...app.querySelectorAll('[data-add]')].find((b) => b.dataset.key === (rec.id || rec.date));
  if (!btn) return;
  btn.onclick = () => { examAddTasks(rec); btn.textContent = t('ex_added', { n: (rec.recommendations || []).length }); btn.disabled = true; };
}

function examAddTasks(rec) {
  const cur = DIAG_CUR();
  const items = (rec.recommendations || []).map((id, i) => {
    const n = dnode(id); if (!n) return null;
    return { text: `[${cur.subjectLabel(rec.subject)} 보완 ${i + 1}] ${cur.gradeLabel(n.grade)} ${n.unit} — ${n.guide}`.slice(0, 80), done: false };
  }).filter(Boolean);
  state.tasks = [...items, ...state.tasks].slice(0, 200);
  save('tasks');
}

function renderExamResult(app) {
  const recs = ex.records.filter((r) => r && r.subject);
  app.innerHTML = `<div class="card"><h2>${t('ex_this_run')}</h2><p class="sub">${esc(dGrade(ex.grade))} · ${recs.map((r) => dSubj(r.subject).label).join(' · ')}${ex.local ? ' · ' + t('ex_local_note') : ''}</p>
      <div class="actions"><button id="exhome">${t('ex_back')}</button><button class="primary" id="exagain">${t('ex_again')}</button></div></div>
    ${recs.map((r) => examRecordCard(r)).join('')}`;
  recs.forEach((r) => examBindAdd(app, r));
  $('#exhome').onclick = () => { ex.mode = 'home'; render(); scrollTo(0, 0); };
  $('#exagain').onclick = () => { ex.mode = 'home'; ex.records = []; render(); scrollTo(0, 0); };
}

function renderExamDetail(app, rec) {
  app.innerHTML = `<div class="card"><div class="row"><button id="exback">← ${t('ex_back')}</button></div></div>${examRecordCard(rec)}`;
  examBindAdd(app, rec);
  $('#exback').onclick = () => { ex.mode = 'home'; ex.detail = null; render(); };
}

// ---------- 다른 화면(강사 대시보드·보호자 리포트·보호자 홈)에서 쓰는 조각 ----------
function examRowsHtml() {
  const cur = DIAG_CUR();
  const recs = cur.subjectIds.map((s) => examLatest(s)).filter(Boolean);
  if (!recs.length) return `<p class="sub">${t('ex_no_history')}</p>`;
  return recs.map((r) => {
    const gap = r.rootGap ? dnode(r.rootGap) : null;
    return `<div class="kv"><span><b>${esc(cur.subjectLabel(r.subject))}</b> · ${esc(t('ex_reached'))} ${esc(r.reached ? dGrade(r.reached) : '-')}</span><span class="sub">${gap ? `${esc(t('ex_gap'))} ${esc(dGrade(gap.grade))} ${esc(gap.unit)}` : esc(t('ex_no_gap'))}</span></div>`;
  }).join('');
}

// 인쇄 문서(학부모 리포트)에 들어가는 계통 진단 표
function examDocSection() {
  const cur = DIAG_CUR();
  const recs = cur.subjectIds.map((s) => examLatest(s)).filter(Boolean);
  if (!recs.length) return '';
  return `<div class="docsec"><h3>${t('ex_title')}</h3><table class="rtbl"><tbody>${recs.map((r) => {
    const gap = r.rootGap ? dnode(r.rootGap) : null;
    const plan = (r.recommendations || []).map((id) => dnode(id)).filter(Boolean).slice(0, 3);
    return `<tr><td class="k">${esc(cur.subjectLabel(r.subject))}</td><td>${esc(t('ex_reached'))} <b>${esc(r.reached ? dGrade(r.reached) : '-')}</b> · ${gap ? `${esc(t('ex_gap'))} <b>${esc(dGrade(gap.grade))} ${esc(gap.unit)}</b>` : esc(t('ex_no_gap'))} <span class="sub">(${esc(r.date)})</span>${plan.length ? `<br><span class="sub">${t('ex_plan_title')}: ${plan.map((n) => `${esc(dGrade(n.grade))} ${esc(n.unit)}`).join(' → ')}</span>` : ''}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}
