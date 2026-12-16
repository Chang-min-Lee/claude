// 학습 트랙(학생 student / 성인 adult) 공통 규칙.
// Node(server.js)와 Cloudflare Worker(src/worker.js)가 이 파일 하나를 함께 쓰므로
// 트랙 판정·전환·숨김 규칙이 두 서버에서 항상 같다. (Worker 는 ESM 에서 default 로 가져와 구조 분해한다)
//
// 저장 위치: 계정은 user.track, 로그인 전 체험은 data.profile.track.
// 값이 없으면 student — 기존 계정·기존 데이터가 그대로 학생 트랙으로 동작한다(하위 호환).
const { TRACKS } = require('./sanitize');

const GROUP_OF_GRADE = {
  e1: 'elementary', e2: 'elementary', e3: 'elementary', e4: 'elementary', e5: 'elementary', e6: 'elementary',
  m1: 'middle', m2: 'middle', m3: 'middle', h1: 'high', h2: 'high', h3: 'high',
};

// 이 계정의 트랙. 계정 값이 우선이고, 없으면 프로필(체험·옛 데이터) 값을 본다.
function trackOf(u) {
  const raw = u?.track || u?.data?.profile?.track || '';
  return raw === 'adult' ? 'adult' : 'student';
}
const isAdult = (u) => trackOf(u) === 'adult';

// 요청 본문의 track (없거나 잘못된 값이면 fallback)
const trackOfBody = (b, fallback = 'student') => (TRACKS.includes(b?.track) ? b.track : fallback);

// 강사가 학생을 등록할 때: 화면에서 고른 트랙 → 없으면 나이 구분(성인/직장인)으로 정한다.
const trackForGroup = (wanted, group) => (TRACKS.includes(wanted) ? wanted : group === 'adult' ? 'adult' : 'student');

// 트랙 전환: 프로필의 이름·나이 구분만 트랙에 맞춘다. 학년·학부모 값은 지우지 않고 숨기기만 한다(되돌릴 수 있게).
function applyTrack(u, track) {
  u.track = track;
  const prof = u.data?.profile;
  if (prof) {
    prof.track = track;
    if (track === 'adult') prof.group = 'adult';
    else if (prof.group === 'adult') prof.group = GROUP_OF_GRADE[prof.grade] || 'high';
  }
  return u;
}

// 성인 트랙 응답에서 학년·학부모 항목을 뺀다(화면에서 감추는 것으로 끝내지 않고 API 에서도 내리지 않는다).
function maskAdultData(data, track) {
  if (track !== 'adult' || !data || !data.profile) return data;
  const d = { ...data, profile: { ...data.profile } };
  delete d.profile.grade;
  delete d.profile.parentName;
  delete d.profile.parentPhone;
  return d;
}

// 성인 트랙 계정이 클라이언트 저장으로 학년·학부모 값을 다시 채우지 못하게 한다.
// 다만 이전에 저장해 둔 값은 지우지 않고 그대로 살려 둔다(트랙을 되돌리면 다시 보이게).
function stripAdultProfile(clean, track, prev) {
  if (track !== 'adult' || !clean || !clean.profile) return clean;
  const p = { ...clean.profile };
  const old = prev || {};
  delete p.grade;
  delete p.parentName;
  delete p.parentPhone;
  for (const k of ['grade', 'parentName', 'parentPhone']) if (old[k]) p[k] = old[k];
  return { ...clean, profile: p };
}

module.exports = { TRACKS, GROUP_OF_GRADE, trackOf, isAdult, trackOfBody, trackForGroup, applyTrack, maskAdultData, stripAdultProfile };
