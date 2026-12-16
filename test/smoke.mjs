// SMART Edu (Workers+D1) 스모크 테스트.
//   로컬:  npm run db:init:local && npm run dev   (다른 터미널에서) npm test
//   배포본: BASE_URL=https://smart-edu.<계정>.workers.dev ADMIN_EMAIL=... ADMIN_PASSWORD=... npm test
// 관리자 계정은 서버의 ADMIN_EMAIL/ADMIN_PASSWORD 환경변수(.dev.vars 또는 wrangler secret)로 만들어진다.
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '');
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@example.com').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'adminpassword1';

let pass = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) { pass++; return true; }
  failures.push(`${name}${extra ? ` — ${typeof extra === 'string' ? extra : JSON.stringify(extra)}` : ''}`);
  return false;
}
const eq = (actual, expected, name) => ok(actual === expected, name, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);

async function req(method, path, { body, token, lang, ip, headers } = {}) {
  const h = {
    ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    ...(lang ? { 'x-lang': lang } : {}),
    ...(token ? { authorization: 'Bearer ' + token } : {}),
    ...(ip ? { 'x-forwarded-for': ip } : {}),
    ...headers,
  };
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* HTML 등 */ }
  return { status: r.status, json, text, headers: r.headers };
}
const get = (p, o) => req('GET', p, o);
const post = (p, body, o = {}) => req('POST', p, { ...o, body });
const put = (p, body, o = {}) => req('PUT', p, { ...o, body });
const del = (p, o) => req('DELETE', p, o);

const stamp = Date.now().toString(36);
const today = new Date().toISOString().slice(0, 10); // 서버(Workers)는 UTC 기준 날짜를 쓴다
let ipN = 0;
const nextIp = () => `10.10.0.${++ipN}`;

const run = async () => {
  // 1. 정적 파일·헬스체크
  const health = await get('/healthz');
  eq(health.status, 200, 'healthz 200');
  eq(health.json?.storage, 'd1', 'healthz storage=d1');
  const home = await get('/');
  eq(home.status, 200, 'index 200');
  ok(/스마트에듀/.test(home.text), 'index HTML served');
  ok((home.headers.get('content-security-policy') || '').includes("default-src 'self'"), 'CSP header on HTML');
  const css = await get('/style.css');
  eq(css.status, 200, 'style.css 200');
  ok((css.headers.get('content-type') || '').includes('text/css'), 'style.css content-type');
  const manifest = await get('/manifest.webmanifest');
  ok((manifest.headers.get('content-type') || '').includes('manifest'), 'manifest content-type');
  eq((await get('/nope.js')).status, 404, 'missing asset 404');
  eq((await get('/api/nope')).status, 404, 'unknown api 404');

  // 2. 가입·로그인·동기화
  const a = `kid-${stamp}@test.co`;
  eq((await post('/api/signup', { email: 'bad', password: 'password1', name: 'A' }, { ip: nextIp() })).status, 400, 'signup bad email 400');
  eq((await post('/api/signup', { email: a, password: 'short', name: 'A' }, { ip: nextIp() })).status, 400, 'signup short pw 400');
  const su = await post('/api/signup', { email: a, password: 'password1', name: '민지' }, { ip: nextIp() });
  eq(su.status, 200, 'signup 200');
  ok(su.json?.token && su.json?.user?.shareCode, 'signup returns token+shareCode');
  eq(su.json?.user?.role, 'learner', 'signup role learner');
  eq((await post('/api/signup', { email: a.toUpperCase(), password: 'password1', name: 'x' }, { ip: nextIp() })).status, 409, 'duplicate email 409');
  eq((await post('/api/login', { email: a, password: 'wrongpass1' }, { ip: nextIp() })).status, 401, 'wrong password 401');
  const li = await post('/api/login', { email: a, password: 'password1' }, { ip: nextIp() });
  eq(li.status, 200, 'login 200');
  let token = li.json.token;
  eq((await get('/api/me', { token })).json?.user?.name, '민지', 'me name');

  await put('/api/data', { data: { profile: { name: '민지', group: 'elementary' }, tasks: [{ text: '수학 1단원', done: false }], evil: 1 } }, { token });
  const me = await get('/api/me', { token });
  eq(me.json?.data?.profile?.group, 'elementary', 'data saved');
  eq(me.json?.data?.evil, undefined, 'unknown key dropped');
  eq((await get('/api/dashboard', { token })).status, 403, 'learner dashboard 403');
  eq((await get('/api/staff', { token })).status, 403, 'learner staff 403');
  ok((await get('/api/export', { token })).json?.account?.email === a, 'export account');

  // 3. 관리자(환경변수 부트스트랩)
  const adminLogin = await post('/api/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, { ip: nextIp() });
  if (!ok(adminLogin.status === 200, 'admin login (ADMIN_EMAIL/ADMIN_PASSWORD 확인)', adminLogin.json)) {
    console.error('\n관리자 로그인이 실패했습니다. .dev.vars(또는 배포 환경변수)의 ADMIN_EMAIL/ADMIN_PASSWORD 와 같은 값으로 실행하세요.');
    return finish();
  }
  const admin = adminLogin.json.token;

  // 4. 강사·학생 등록
  const tEmail = `teacher-${stamp}@test.co`;
  const tc = await post('/api/staff', { email: tEmail, password: 'teacherpw1', name: '김강사', role: 'teacher' }, { token: admin });
  eq(tc.status, 200, 'admin creates teacher');
  const tl = await post('/api/login', { email: tEmail, password: 'teacherpw1' }, { ip: nextIp() });
  eq(tl.status, 200, 'teacher login');
  const teacher = tl.json.token;

  const st = await post('/api/students', { name: '박학생', group: 'middle', goalLabel: '중간고사', goalDate: '2027-06-30' }, { token: teacher });
  eq(st.status, 200, 'teacher creates student');
  const sid = st.json.id, shareCode = st.json.shareCode;
  ok(sid && shareCode, 'student id/shareCode');

  const dash = await get('/api/dashboard?today=' + today, { token: teacher });
  eq(dash.status, 200, 'teacher dashboard 200');
  eq(dash.json?.learners?.length, 1, 'dashboard lists 1 learner');
  eq(dash.json?.learners?.[0]?.name, '박학생', 'dashboard learner name');

  // 5. 출결·입퇴실
  eq((await post('/api/attendance', { date: today, marks: { [sid]: 'p' } }, { token: teacher })).json?.saved, 1, 'attendance saved');
  const vin = await post('/api/visits', { date: today, time: '09:00', marks: { [sid]: 'in' } }, { token: teacher });
  eq(vin.json?.saved, 1, 'visit in saved');
  const vout = await post('/api/visits', { date: today, time: '10:30', marks: { [sid]: 'out' } }, { token: teacher });
  eq(vout.json?.saved, 1, 'visit out saved');
  const after = await get('/api/dashboard?today=' + today, { token: teacher });
  const L = after.json.learners[0];
  eq(L.todayMin, 90, 'visit minutes added to log');
  eq(L.attRate, 100, 'attendance rate');

  // 6. 학생 상세·메시지·상담일지
  const sd = await get('/api/students/' + sid, { token: teacher });
  eq(sd.status, 200, 'teacher reads student');
  ok(sd.json?.canWrite === true, 'teacher canWrite');
  const msg = await post(`/api/students/${sid}/messages`, { text: '이번 주 화이팅!' }, { token: teacher });
  eq(msg.json?.messages?.length, 1, 'staff message stored');
  eq(msg.json?.messages?.[0]?.from, 'staff', 'message from staff');
  const cs = await post(`/api/students/${sid}/counsel`, { text: '상담 내용', topic: '학습', actions: ['주 3회 복습'] }, { token: teacher });
  eq(cs.json?.counsel?.length, 1, 'counsel added');
  const cid = cs.json.counsel[0].id;
  eq((await del(`/api/students/${sid}/counsel/${cid}`, { token: teacher })).json?.counsel?.length, 0, 'counsel deleted');

  // 7. 학부모 공유 링크(개인정보 차단 확인)
  const pl = await post(`/api/students/${sid}/parent-link`, {}, { token: teacher });
  ok(pl.json?.token?.length >= 40, 'parent link issued');
  const pr = await get('/api/parent?t=' + pl.json.token);
  eq(pr.status, 200, 'parent report 200');
  eq(pr.json?.name, '박학생', 'parent report name');
  ok(!('messages' in (pr.json?.data || {})), 'parent: no messages');
  ok(!('counsel' in (pr.json?.data || {})), 'parent: no counsel');
  eq((await get('/api/parent?t=' + 'x'.repeat(40))).status, 404, 'parent bad token 404');

  // 8. 강의 카탈로그·설정·베타 의견
  const cc = await post('/api/courses', { title: 'EBSi 수학', platform: 'EBSi', url: 'https://www.ebsi.co.kr', groups: ['middle'], tags: ['concept'] }, { token: teacher });
  eq(cc.status, 200, 'course created');
  const cid2 = cc.json.course.id;
  ok((await get('/api/courses', { token })).json?.courses?.some((x) => x.id === cid2), 'course listed');
  ok(!(await del('/api/courses/' + cid2, { token: teacher })).json?.courses?.some((x) => x.id === cid2), 'course deleted');

  eq((await put('/api/settings', { orgName: '하리보캠퍼스', orgPhone: '010-0000-0000' }, { token: admin })).json?.orgName, '하리보캠퍼스', 'settings saved');
  eq((await get('/api/settings')).json?.orgName, '하리보캠퍼스', 'settings public read');
  eq((await get('/api/settings')).json?.beta, true, 'settings beta flag (vars BETA=1)');
  eq((await put('/api/settings', { orgName: 'x' }, { token: teacher })).status, 403, 'settings teacher 403');

  eq((await post('/api/feedback', { text: '좋아요', kind: 'praise' }, { ip: nextIp() })).status, 200, 'feedback without login');
  const fbs = await get('/api/feedback', { token: admin });
  ok(fbs.json?.feedback?.length >= 1, 'admin reads feedback');
  const fid = fbs.json.feedback[0].id;
  eq((await post(`/api/feedback/${fid}/done`, {}, { token: admin })).json?.done, true, 'feedback done toggle');

  // 9. 데이터 현황·AI 기본 동작
  const an = await get('/api/analytics', { token: admin });
  ok(an.json?.n >= 2, 'analytics counts learners (email + managed)', an.json);
  ok(Array.isArray((await get('/api/analytics/export', { token: admin })).json?.rows), 'analytics export rows');

  const plan = await post('/api/plan', { goal: 'TOPIK 5급', weeks: 4, hours: 5, group: 'high' }, { ip: nextIp() });
  eq(plan.status, 200, 'plan 200 (AI 키 없으면 규칙 기반)');
  ok((plan.json?.tasks || []).length >= 4, 'plan tasks');
  const quiz = await post('/api/quiz', { subject: '수학', count: 3 }, { ip: nextIp() });
  ok(quiz.status === 503 || (quiz.status === 200 && quiz.json?.questions?.length), 'quiz 503 without key or 200 with key');

  // 10. 비밀번호 재설정 코드 → 기존 세션 무효화
  const rc = await post(`/api/users/${sid}/reset-code`, {}, { token: admin });
  eq(rc.status, 400, 'reset-code for managed student without email 400');
  const meUser = (await get('/api/me', { token })).json.user;
  const rc2 = await post(`/api/users/${meUser.id}/reset-code`, {}, { token: admin });
  eq(rc2.status, 200, 'admin issues reset code');
  const rseg = rc2.json.code;
  eq((await post('/api/reset', { email: a, code: 'WRONGCODE', password: 'newpass123' }, { ip: nextIp() })).status, 400, 'reset wrong code 400');
  const rs = await post('/api/reset', { email: a, code: rseg, password: 'newpass123' }, { ip: nextIp() });
  eq(rs.status, 200, 'reset with code 200');
  eq((await get('/api/me', { token })).status, 401, 'old token invalid after reset');
  eq((await post('/api/login', { email: a, password: 'password1' }, { ip: nextIp() })).status, 401, 'old password rejected');
  const newToken = rs.json.token;

  // 11. 비밀번호 변경
  eq((await post('/api/password', { current: 'wrong', next: 'another123' }, { token: newToken })).status, 401, 'password wrong current 401');
  const ch = await post('/api/password', { current: 'newpass123', next: 'another123' }, { token: newToken });
  eq(ch.status, 200, 'password changed');
  const chToken = ch.json.token;
  eq((await get('/api/me', { token: newToken })).status, 401, 'previous token dropped after password change');

  // 12. 관리자 백업
  const bk = await get('/api/backup', { token: admin });
  eq(bk.status, 200, 'backup 200');
  ok((bk.headers.get('content-disposition') || '').includes('attachment'), 'backup attachment header');
  ok((() => { try { return JSON.parse(bk.text).users.length >= 3; } catch { return false; } })(), 'backup JSON has users');
  eq((await get('/api/backup', { token: chToken })).status, 403, 'backup learner 403');

  // 12.5 등록 기간·보류·담당 배정·활성화(claim)·보호자 연결
  const dayPlus = (n) => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  await put(`/api/students/${sid}/data`, { data: { consent: { research: true } } }, { token: teacher });
  const per = await post(`/api/students/${sid}/period`, { extendDays: 30, today }, { token: teacher });
  eq(per.json?.endDate, dayPlus(30), 'period extend 30 days');
  eq(per.json?.status, 'active', 'period status active');
  const sn = await post(`/api/students/${sid}/snooze`, { days: 3 }, { token: teacher });
  eq(sn.json?.snoozeUntil, dayPlus(3), 'snooze until +3');
  ok((await get('/api/dashboard?today=' + today, { token: teacher })).json?.learners?.[0]?.snoozed === true, 'dashboard snoozed flag');
  await post(`/api/students/${sid}/snooze`, { days: 0 }, { token: teacher });

  const staffList = await get('/api/staff', { token: admin });
  const tid = staffList.json.staff.find((x) => x.email === tEmail)?.id;
  eq((await put(`/api/students/${sid}/meta`, { teacherId: '' }, { token: admin })).status, 200, 'meta unassign teacher');
  eq((await get('/api/dashboard?today=' + today, { token: teacher })).json?.learners?.length, 0, 'teacher lost student after unassign');
  eq((await put(`/api/students/${sid}/meta`, { teacherId: tid }, { token: admin })).status, 200, 'meta assign teacher');
  eq((await get('/api/dashboard?today=' + today, { token: teacher })).json?.learners?.length, 1, 'teacher got student back');

  const share = (await get('/api/students/' + sid, { token: teacher })).json.user.shareCode;
  const regen = await post('/api/regen-code', {}, { token: teacher });
  ok(/^[0-9A-F]{8}$/.test(regen.json?.shareCode || ''), 'regen-code format');
  eq(share, (await get('/api/students/' + sid, { token: teacher })).json.user.shareCode, 'shareCode unchanged by regen');

  const claimEmail = `claimed-${stamp}@test.co`;
  const claim = await post('/api/claim', { code: share, email: claimEmail, password: 'claimpass1' }, { ip: nextIp() });
  eq(claim.status, 200, 'claim managed student');
  const learnerToken = claim.json.token;
  eq((await post('/api/claim', { code: share, email: 'other@test.co', password: 'claimpass1' }, { ip: nextIp() })).status, 404, 'used share code rejected');
  const myMsg = await post(`/api/students/${sid}/messages`, { text: '선생님 감사합니다' }, { token: learnerToken });
  eq(myMsg.json?.messages?.at(-1)?.from, 'learner', 'learner message');
  eq((await get('/api/students/' + sid, { token: teacher })).json?.data?.messages?.length, 2, 'teacher sees both messages');

  const gEmail = `guardian-${stamp}@test.co`;
  const gs = await post('/api/signup', { email: gEmail, password: 'guardianpw1', name: '보호자', role: 'guardian' }, { ip: nextIp() });
  eq(gs.status, 200, 'guardian signup');
  const gToken = gs.json.token;
  eq((await post('/api/link', { code: share }, { token: gToken })).status, 404, 'link with rotated code 404');
  const newShare = (await get('/api/students/' + sid, { token: teacher })).json.user.shareCode;
  eq((await post('/api/link', { code: newShare }, { token: gToken })).json?.name, '박학생', 'guardian link');
  eq((await get('/api/guardians', { token: learnerToken })).json?.guardians?.length, 1, 'learner sees guardian');
  const gView = await get('/api/students/' + sid, { token: gToken });
  eq(gView.status, 200, 'guardian reads learner');
  eq(gView.json?.canWrite, false, 'guardian read-only');
  ok(!('messages' in (gView.json?.data || {})) && !('counsel' in (gView.json?.data || {})), 'guardian: no messages/counsel');
  eq((await put('/api/data', { data: { profile: { name: 'x' } } }, { token: gToken })).status, 403, 'guardian cannot save learner data');
  eq((await post('/api/unlink', { id: sid }, { token: gToken })).status, 200, 'guardian unlink');
  eq((await get('/api/guardians', { token: learnerToken })).json?.guardians?.length, 0, 'unlink reflected');

  eq((await put('/api/staff/' + tid, { name: '김강사2' }, { token: admin })).status, 200, 'staff rename');
  eq((await get('/api/staff', { token: admin })).json.staff.find((x) => x.id === tid)?.name, '김강사2', 'staff rename reflected');

  await put(`/api/students/${sid}/data`, { data: { deep: { holland: [{ date: today, cat: { R: 4, I: 3, A: 2, S: 5, E: 1, C: 3 }, overall: 3.6 }] } } }, { token: teacher });
  const ax = await get('/api/analytics/export', { token: admin });
  ok((ax.json?.rows || []).some((r) => r.holland?.overall === 3.6), 'analytics export includes research consent row');

  const delS = await del('/api/students/' + sid, { token: teacher });
  eq(delS.json?.unlinked, true, 'claimed student is unlinked, not deleted');
  eq((await get('/api/dashboard?today=' + today, { token: teacher })).json?.learners?.length, 0, 'unlinked student off teacher dashboard');

  // 13. 계정 찾기·강사 관리
  const acc = await get('/api/accounts?q=' + encodeURIComponent('teacher-'), { token: admin });
  ok(acc.json?.accounts?.some((x) => x.email === tEmail), 'accounts search');
  eq((await put('/api/staff/' + meUser.id, { role: 'admin' }, { token: admin })).status, 404, 'staff update: learner 404');
  const selfDel = await del(`/api/staff/${(await get('/api/me', { token: admin })).json.user.id}`, { token: admin });
  eq(selfDel.status, 400, 'admin cannot delete self');

  // 14. 로그아웃·계정 삭제
  eq((await post('/api/logout', {}, { token: chToken })).json?.ok, true, 'logout');
  eq((await get('/api/me', { token: chToken })).status, 401, 'logged out token invalid');
  eq((await post('/api/delete-account', { password: 'wrongpass1' }, { token: chToken })).status, 401, 'delete account wrong pw 401');

  // 14.5 관리자: 강사 삭제 / 본인 계정 삭제
  const t2 = await post('/api/staff', { email: `teacher2-${stamp}@test.co`, password: 'teacherpw2', name: '이강사', role: 'teacher' }, { token: admin });
  eq(t2.status, 200, 'second teacher created');
  eq((await del('/api/staff/' + t2.json.id, { token: admin })).status, 200, 'admin deletes teacher');
  eq((await post('/api/login', { email: `teacher2-${stamp}@test.co`, password: 'teacherpw2' }, { ip: nextIp() })).status, 401, 'deleted teacher cannot log in');
  eq((await post('/api/delete-account', { password: 'claimpass1' }, { token: learnerToken })).json?.ok, true, 'learner deletes own account');
  eq((await get('/api/me', { token: learnerToken })).status, 401, 'deleted account token invalid');

  // 14.8 계통 진단고사: 세션 시작 → 응시 → 결과 저장·조회 (정답은 내려가지 않는다)
  const dg = await post('/api/signup', { email: `diag-${stamp}@test.co`, password: 'password1', name: '진단학생' }, { ip: nextIp() });
  eq(dg.status, 200, 'diag learner signup');
  const dTok = dg.json.token;
  eq((await post('/api/diag/start', { subject: 'art', startGrade: 'e1' }, { token: dTok })).status, 400, 'diag bad subject 400');
  eq((await post('/api/diag/start', { subject: 'math', startGrade: 'e9' }, { token: dTok })).status, 400, 'diag bad grade 400');
  eq((await post('/api/diag/start', { subject: 'math', startGrade: 'm2' })).status, 401, 'diag start needs login');
  const dStart = await post('/api/diag/start', { subject: 'math', startGrade: 'm2' }, { token: dTok });
  eq(dStart.status, 200, 'diag start 200');
  ok(dStart.json?.session?.id && dStart.json?.question?.choices?.length === 4, 'diag returns first question');
  ok(!('answer' in (dStart.json?.question || {})) && !('explain' in (dStart.json?.question || {})), 'diag question hides answer');
  let dq = dStart.json?.question, dLast = null, dGuard = 0;
  while (dq && dGuard++ < 80) {
    dLast = await post('/api/diag/answer', { sessionId: dStart.json.session.id, choice: 1 }, { token: dTok });
    if (dLast.status !== 200) break;
    if (dLast.json.done) break;
    dq = dLast.json.question;
  }
  eq(dLast?.status, 200, 'diag answer 200');
  eq(dLast?.json?.done, true, 'diag session finishes');
  eq(dLast?.json?.result?.subject, 'math', 'diag result subject');
  ok(typeof dLast?.json?.result?.reached === 'object' && Array.isArray(dLast?.json?.result?.breakPoints), 'diag result shape');
  const dRes = await get('/api/diag/results', { token: dTok });
  ok((dRes.json?.exam || []).length >= 1 && !!dRes.json.latest.math, 'diag results stored');
  await put('/api/data', { data: { exam: [{ subject: 'math', date: today, reached: 'h3' }] } }, { token: dTok });
  const dMe = await get('/api/me', { token: dTok });
  ok(dMe.json?.data?.exam?.length === 1 && dMe.json.data.exam[0].reached !== 'h3', 'client cannot overwrite diag results');
  const d2 = await post('/api/diag/start', { subject: 'sci', startGrade: 'e3' }, { token: dTok });
  eq((await get('/api/diag/session/' + d2.json.session.id, { token: dTok })).json?.question?.nodeId, d2.json.question.nodeId, 'diag session resume');

  // 14.9 한국어 레벨테스트: 세션 시작 → 8~20문항 응시 → 판정·추천 반·로드맵 저장·조회
  const kStart = await post('/api/klt/start', {}, { token: dTok });
  eq(kStart.status, 200, 'klt start 200');
  ok(kStart.json?.session?.kind === 'klt' && kStart.json?.question?.choices?.length === 4, 'klt returns first question');
  ok(!('answer' in (kStart.json?.question || {})) && !('explain' in (kStart.json?.question || {})), 'klt question hides answer');
  ok(!!kStart.json?.question?.qVi && !!kStart.json?.question?.levelLabel, 'klt question is bilingual (qVi + level)');
  eq(kStart.json?.session?.startLevel, 'k0', 'klt starts at Level 0');
  eq((await post('/api/klt/start', { startLevel: 't9' }, { token: dTok })).status, 400, 'klt bad level 400');
  eq((await post('/api/klt/start', {})).status, 401, 'klt start needs login');
  let kq = kStart.json?.question, kLast = null, kGuard = 0;
  while (kq && kGuard++ < 40) {
    kLast = await post('/api/klt/answer', { sessionId: kStart.json.session.id, choice: 0 }, { token: dTok });
    if (kLast.status !== 200) break;
    if (kLast.json.done) break;
    kq = kLast.json.question;
  }
  eq(kLast?.status, 200, 'klt answer 200');
  eq(kLast?.json?.done, true, 'klt session finishes');
  ok(['k0', 't1', 't2', 't3', 't4', 't5', 't6'].includes(kLast?.json?.result?.level), 'klt judged a level');
  ok(!!kLast?.json?.result?.className && Array.isArray(kLast?.json?.result?.roadmap) && kLast.json.result.roadmap.length === 4, 'klt result has class + roadmap');
  ok(Array.isArray(kLast?.json?.result?.strands) && kLast.json.result.strands.length === 4, 'klt result has 4 strands');
  ok(kLast?.json?.result?.asked >= 8 && kLast.json.result.asked <= 20, 'klt asked 8-20 questions');
  const kRes = await get('/api/klt/results', { token: dTok });
  ok((kRes.json?.klt || []).length >= 1 && !!kRes.json.latest?.level, 'klt results stored in D1');
  await put('/api/data', { data: { klt: [{ level: 't6', date: today, asked: 16, correct: 16 }] } }, { token: dTok });
  const kMe = await get('/api/me', { token: dTok });
  ok((kMe.json?.data?.klt || []).length === 1 && kMe.json.data.klt[0].level !== 't6', 'client cannot overwrite klt results');
  const k2 = await post('/api/klt/start', {}, { token: dTok });
  eq((await get('/api/klt/session/' + k2.json.session.id, { token: dTok })).json?.question?.nodeId, k2.json.question.nodeId, 'klt session resume');
  eq((await get('/api/klt/session/' + d2.json.session.id, { token: dTok })).status, 404, 'klt ignores diag sessions');

  // 14.10 학습 트랙(학생/성인/한국어) 분리: 계정 트랙 · 트랙별 설정 · 학년/학부모 숨김 · 트랙별 API
  //   (로컬 dev 는 모든 요청이 같은 IP 로 보여 인증 요청은 20회에서 429 가 되므로, 새 가입 대신 트랙 전환·강사 등록으로 확인한다)
  const aTok = dTok;
  await put('/api/data', { data: { profile: { name: '전환학생', group: 'middle', grade: 'm2' } } }, { token: aTok }); // 학생일 때 저장한 학년
  eq((await get('/api/me', { token: aTok })).json?.data?.profile?.grade, 'm2', 'student: grade stored before switching');
  const swA = await post('/api/track', { track: 'adult' }, { token: aTok });
  eq(swA.status, 200, 'switch track to adult 200');
  eq(swA.json?.track, 'adult', 'switch track returns adult');
  eq((await get('/api/me', { token: aTok })).json?.user?.track, 'adult', 'me reports adult track');
  const aPut = await put('/api/data', { data: { profile: { name: '진단학생', group: 'adult', grade: 'm2', parentName: 'Mẹ' }, learner: { focus: 'cert', weeklyHours: 8, note: '자격증' } } }, { token: aTok });
  eq(aPut.status, 200, 'adult data saved');
  const aMe = (await get('/api/me', { token: aTok })).json;
  eq(aMe?.data?.learner?.focus, 'cert', 'adult focus stored in D1');
  eq(aMe?.data?.learner?.weeklyHours, 8, 'adult weekly target hours stored in D1');
  eq(aMe?.data?.profile?.grade, undefined, 'adult: grade hidden from API');
  eq(aMe?.data?.profile?.parentName, undefined, 'adult: parent fields hidden from API');
  const aDiag = await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, { token: aTok });
  eq(aDiag.status, 403, 'adult: grade diagnostic blocked');
  ok(/성인 트랙/.test(aDiag.json?.error || ''), 'adult: diag blocked with adult message', aDiag.json);
  ok(/người lớn/.test((await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, { token: aTok, lang: 'vi' })).json?.error || ''), 'adult: diag blocked in Vietnamese too');
  const aKlt = await post('/api/klt/start', {}, { token: aTok });
  eq(aKlt.status, 403, 'adult: korean level test blocked (한국어 트랙으로 분리)');
  ok(/성인 트랙/.test(aKlt.json?.error || ''), 'adult: klt blocked with adult message', aKlt.json);
  // 한국어 트랙
  const swK = await post('/api/track', { track: 'korean' }, { token: aTok });
  eq(swK.status, 200, 'switch track to korean 200');
  eq(swK.json?.track, 'korean', 'switch track returns korean');
  const kPut = await put('/api/data', { data: { profile: { name: '진단학생', group: 'adult', parentPhone: '010' }, korean: { purpose: 'work', targetLevel: 't5', weeklyHours: 7 } } }, { token: aTok });
  eq(kPut.status, 200, 'korean data saved');
  const koMe = (await get('/api/me', { token: aTok })).json;
  eq(koMe?.data?.korean?.purpose, 'work', 'korean purpose stored in D1');
  eq(koMe?.data?.korean?.targetLevel, 't5', 'korean target level stored in D1');
  eq(koMe?.data?.profile?.grade, undefined, 'korean: grade hidden from API');
  eq(koMe?.data?.profile?.parentPhone, undefined, 'korean: parent fields hidden from API');
  eq((await post('/api/klt/start', {}, { token: aTok })).status, 200, 'korean: level test allowed');
  const kDiag = await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, { token: aTok });
  eq(kDiag.status, 403, 'korean: grade diagnostic blocked');
  ok(/한국어 트랙/.test(kDiag.json?.error || ''), 'korean: diag blocked with korean message', kDiag.json);
  ok(/tiếng Hàn/.test((await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, { token: aTok, lang: 'vi' })).json?.error || ''), 'korean: diag blocked in Vietnamese too');
  eq((await post('/api/track', { track: 'nope' }, { token: aTok })).status, 400, 'bad track 400');
  const swS = await post('/api/track', { track: 'student' }, { token: aTok });
  eq(swS.json?.track, 'student', 'switch back to student');
  const sMe = (await get('/api/me', { token: aTok })).json;
  eq(sMe?.data?.profile?.grade, 'm2', 'student track: grade comes back after round trip');
  eq(sMe?.data?.korean?.purpose, 'work', 'korean settings kept after switching back');
  eq((await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, { token: aTok })).status, 200, 'student track: diagnostic allowed again');
  // 강사 등록: 한국어 트랙
  const korStu = await post('/api/students', { name: 'Hương', track: 'korean', purpose: 'study', targetLevel: 't4', weeklyHours: 6 }, { token: teacher });
  eq(korStu.status, 200, 'teacher creates korean learner');
  const kOne = await get('/api/students/' + korStu.json.id, { token: teacher });
  eq(kOne.json?.user?.track, 'korean', 'korean learner track stored in D1');
  eq(kOne.json?.data?.korean?.purpose, 'study', 'korean learner purpose stored in D1');
  eq(kOne.json?.data?.korean?.targetLevel, 't4', 'korean learner target stored in D1');
  eq(kOne.json?.user?.parentToken, undefined, 'korean learner has no parent link');
  eq((await post(`/api/students/${korStu.json.id}/parent-link`, {}, { token: teacher })).status, 400, 'korean learner: no parent link');
  ok(/학부모/.test((await post(`/api/students/${korStu.json.id}/parent-link`, {}, { token: teacher })).json?.error || ''), 'korean learner: parent link blocked with message');
  eq((await post('/api/klt/start', { learnerId: korStu.json.id }, { token: teacher })).status, 200, 'korean learner: level test allowed');
  eq((await post('/api/diag/start', { learnerId: korStu.json.id, subject: 'math', startGrade: 'm1' }, { token: teacher })).status, 403, 'korean learner: grade diagnostic blocked');
  // 강사 등록: 성인 트랙
  const adultStu = await post('/api/students', { name: 'Đức', track: 'adult', focus: 'job', weeklyHours: 6 }, { token: teacher });
  eq(adultStu.status, 200, 'teacher creates adult learner');
  const aOne = await get('/api/students/' + adultStu.json.id, { token: teacher });
  eq(aOne.json?.user?.track, 'adult', 'adult learner track stored in D1');
  eq(aOne.json?.data?.learner?.focus, 'job', 'adult learner focus stored in D1');
  eq(aOne.json?.data?.learner?.weeklyHours, 6, 'adult learner weekly target stored in D1');
  eq(aOne.json?.user?.parentToken, undefined, 'adult learner has no parent link');
  eq((await post('/api/klt/start', { learnerId: adultStu.json.id }, { token: teacher })).status, 403, 'adult learner: level test blocked');
  eq((await post('/api/diag/start', { learnerId: adultStu.json.id, subject: 'math', startGrade: 'm1' }, { token: teacher })).status, 403, 'adult learner: grade diagnostic blocked');
  const aDash = await get('/api/dashboard?today=' + today, { token: teacher });
  eq(aDash.json?.learners?.find((l) => l.id === adultStu.json.id)?.track, 'adult', 'dashboard marks adult track');
  eq(aDash.json?.learners?.find((l) => l.id === korStu.json.id)?.track, 'korean', 'dashboard marks korean track');
  const kidStu = await post('/api/students', { name: '학생2', group: 'high' }, { token: teacher });
  eq((await get('/api/students/' + kidStu.json.id, { token: teacher })).json?.user?.track, 'student', 'student learner defaults to student track');
  eq((await post(`/api/students/${kidStu.json.id}/parent-link`, {}, { token: teacher })).status, 200, 'student learner: parent link allowed');

  // 15. 속도 제한: 같은 IP 로 21번째 인증 요청은 429.
  //     로컬 dev 에서는 모든 요청이 같은 IP 로 보이므로(cf-connecting-ip), 이 검사는 한 번만 돌릴 수 있다.
  //     TEST_RATE_LIMIT=1 일 때만 실행한다(배포본에서 반복 실행하면 15분간 로그인이 막힌다).
  if (process.env.TEST_RATE_LIMIT === '1') {
    let last;
    for (let i = 0; i < 22; i++) last = await post('/api/login', { email: 'no@x.co', password: 'wrongpass1' });
    eq(last.status, 429, 'rate limit 429 after 20 auth attempts');
    eq((await get('/healthz')).status, 200, 'healthz unaffected by auth rate limit');
    eq((await get('/api/me', { token: teacher })).status, 200, 'session endpoints unaffected by auth rate limit');
  } else {
    console.log('(속도 제한 검사는 TEST_RATE_LIMIT=1 일 때 실행합니다)');
  }

  finish();
};

function finish() {
  console.log(`\n${BASE}`);
  console.log(`통과 ${pass} / 실패 ${failures.length}`);
  if (failures.length) { for (const f of failures) console.log('  ✗ ' + f); process.exitCode = 1; }
  else console.log('모든 스모크 테스트를 통과했습니다.');
}

run().catch((e) => { console.error('테스트 실행 오류:', e); process.exitCode = 1; });
