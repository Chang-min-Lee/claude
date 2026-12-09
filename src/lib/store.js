// D1 저장소 어댑터. 기존 lib/store.js(Node SQLite/JSON)를 대체한다.
// 구조는 그대로다: users(id, body JSON) / sessions(hash, user_id, exp) / kv(k, v JSON) + 속도 제한용 hits.
// 한 요청에서 db.users·db.kv 를 한 번 읽어 메모리에서 쓰고, 바뀐 행만 saveUsers/saveKv 로 되쓴다.
const CHUNK = 40; // D1 batch 한 번에 보내는 문장 수(플랫폼 상한보다 여유 있게)

export function createStore(env) {
  const DB = env?.DB;
  if (!DB) throw new Error('D1 binding "DB" is not configured');

  const runBatch = async (stmts) => {
    for (let i = 0; i < stmts.length; i += CHUNK) {
      const part = stmts.slice(i, i + CHUNK);
      if (part.length) await DB.batch(part);
    }
  };

  return {
    kind: 'd1',
    async load() {
      const [users, kv] = await DB.batch([DB.prepare('SELECT id, body FROM users'), DB.prepare('SELECT k, v FROM kv')]);
      const db = { users: {}, kv: {} };
      for (const r of users.results || []) { try { db.users[r.id] = JSON.parse(r.body); } catch { /* 깨진 행은 건너뛴다 */ } }
      for (const r of kv.results || []) { try { db.kv[r.k] = JSON.parse(r.v); } catch {} }
      return db;
    },
    async saveUsers(list) {
      const rows = [...new Map((list || []).filter((u) => u && u.id).map((u) => [u.id, u])).values()];
      const now = Date.now();
      await runBatch(rows.map((u) => DB.prepare(
        'INSERT INTO users(id, email, body, updated_at) VALUES(?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email=excluded.email, body=excluded.body, updated_at=excluded.updated_at',
      ).bind(u.id, u.email ? String(u.email).toLowerCase() : null, JSON.stringify(u), now)));
    },
    removeUser(id) {
      return runBatch([DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(id), DB.prepare('DELETE FROM users WHERE id=?').bind(id)]);
    },
    saveSession(hash, userId, exp) {
      return DB.prepare('INSERT INTO sessions(hash, user_id, exp) VALUES(?, ?, ?) ON CONFLICT(hash) DO UPDATE SET user_id=excluded.user_id, exp=excluded.exp').bind(hash, userId, exp).run();
    },
    async getSession(hash) {
      const r = await DB.prepare('SELECT user_id AS userId, exp FROM sessions WHERE hash=?').bind(hash).first();
      return r || null;
    },
    removeSession(hash) { return DB.prepare('DELETE FROM sessions WHERE hash=?').bind(hash).run(); },
    removeSessionsOf(userId) { return DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(userId).run(); },
    purgeSessions(now) { return DB.prepare('DELETE FROM sessions WHERE exp < ?').bind(now).run(); },
    saveKv(k, v) {
      return DB.prepare('INSERT INTO kv(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, JSON.stringify(v)).run();
    },
    // 속도 제한: isolate 메모리는 요청마다 초기화되므로 D1 에 남겨 여러 isolate 에서도 같은 한도를 쓴다.
    async countHits(k, since) {
      const r = await DB.prepare('SELECT COUNT(*) AS n FROM hits WHERE k=? AND at>?').bind(k, since).first();
      return r ? Number(r.n) : 0;
    },
    addHit(k, at) { return DB.prepare('INSERT INTO hits(k, at) VALUES(?, ?)').bind(k, at).run(); },
    cleanupHits(before) { return DB.prepare('DELETE FROM hits WHERE at < ?').bind(before).run(); },
    // 계통 진단고사 세션(진행 중 응시 상태 + 최종 결과). 사용자 행(JSON body)과 분리해 둔다.
    saveDiag(rec) {
      return DB.prepare('INSERT INTO diag_sessions(id, user_id, body, updated_at) VALUES(?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET body=excluded.body, updated_at=excluded.updated_at')
        .bind(rec.id, rec.learnerId, JSON.stringify(rec), rec.updatedAt || Date.now()).run();
    },
    async getDiag(id) {
      const r = await DB.prepare('SELECT body FROM diag_sessions WHERE id=?').bind(id).first();
      if (!r) return null;
      try { return JSON.parse(r.body); } catch { return null; }
    },
    removeDiag(id) { return DB.prepare('DELETE FROM diag_sessions WHERE id=?').bind(id).run(); },
    purgeDiag(before) { return DB.prepare('DELETE FROM diag_sessions WHERE updated_at < ?').bind(before).run(); },
  };
}
