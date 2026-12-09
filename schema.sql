-- SMART Edu (jinro-ai) — Cloudflare D1 스키마
-- 적용:  npx wrangler d1 execute smart-edu --file=./schema.sql --remote
-- 로컬:  npx wrangler d1 execute smart-edu --file=./schema.sql --local
-- 여러 번 실행해도 안전하다(CREATE ... IF NOT EXISTS).

-- 사용자: 기존 Node 판과 같이 계정 전체를 JSON(body)으로 보관하고,
-- 이메일만 UNIQUE 인덱스로 중복 가입을 막는다. (email 이 NULL 인 강사 등록 학생은 제한 없음)
CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,
  email      TEXT,
  body       TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email);
CREATE INDEX IF NOT EXISTS users_updated ON users(updated_at);

-- 로그인 세션: 토큰 원문 대신 SHA-256 해시를 키로 저장한다(기존 서버와 동일).
CREATE TABLE IF NOT EXISTS sessions (
  hash    TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  exp     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_exp  ON sessions(exp);

-- 기관 설정·강의 카탈로그·베타 의견 등 전역 값 (JSON)
CREATE TABLE IF NOT EXISTS kv (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

-- 속도 제한 기록: Workers isolate 메모리는 요청 사이에 유지되지 않으므로 D1 에 남긴다.
CREATE TABLE IF NOT EXISTS hits (
  k  TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hits_k ON hits(k, at);
CREATE INDEX IF NOT EXISTS hits_at ON hits(at);

-- 계통 진단고사 세션: 진행 중인 응시 상태(state)와 최종 결과를 함께 보관한다.
-- 채점·판정은 서버(public/diag-engine.js)가 하므로 정답이 클라이언트로 나가지 않는다.
CREATE TABLE IF NOT EXISTS diag_sessions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  body       TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS diag_user ON diag_sessions(user_id);
CREATE INDEX IF NOT EXISTS diag_updated ON diag_sessions(updated_at);
