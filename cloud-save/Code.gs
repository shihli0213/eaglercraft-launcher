/**
 * Eaglercraft Cloud Save Backend (Google Apps Script + Google Drive)
 *
 * 部署方式：
 * 1. 貼上整份程式碼到你的 Google Apps Script 專案（Code.gs），按 Ctrl+S 儲存。
 * 2. 右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式 (Web app)」。
 * 3. 「執行身分」選「我 (Me)」，「誰可以存取」選「所有人 (Anyone)」。
 * 4. 按「部署」並授權存取 Google Drive，複製產生的「網頁應用程式網址」（結尾為 /exec）。
 * 5. 開啟 launcher.html → 點右上角「☁ 雲端存檔」→ 貼上該網址即可開始使用！
 *
 * 安全機制：
 * - 每個帳號使用獨立隨機 Salt + SHA-256 雜湊儲存密碼（不存明文密碼）。
 * - 登入後核發隨機 Session Token（有效期 7 天），無需每次傳送密碼。
 * - 每位玩家擁有獨立的 Google Drive 子資料夾，嚴格驗證檔案父資料夾 ID，禁止跨帳號存取。
 */

const ROOT_FOLDER_NAME = 'EaglercraftCloudSaves';
const USERS_FILE_NAME = '_users.json';
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 單檔上限 20 MB（避免超過 Apps Script 請求限制）
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 天
const USERNAME_RE = /^[a-zA-Z0-9_-]{3,20}$/;

function doGet() {
  return jsonOut({ ok: true, service: 'Eaglercraft Cloud Save', version: '1.0' });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut({ ok: false, error: '無效的請求內容' });
    }
    const req = JSON.parse(e.postData.contents);
    const action = String(req.action || '');

    switch (action) {
      case 'ping':
        return jsonOut({ ok: true, message: '連線正常！Google Drive 雲端存檔已就緒。' });
      case 'register':
        return handleRegister(req);
      case 'login':
        return handleLogin(req);
      case 'logout':
        return handleLogout(req);
      case 'list':
        return handleList(req);
      case 'upload':
        return handleUpload(req);
      case 'download':
        return handleDownload(req);
      case 'delete':
        return handleDelete(req);
      default:
        return jsonOut({ ok: false, error: '不支援的操作：' + action });
    }
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getRootFolder() {
  const it = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
  if (it.hasNext()) return it.next();
  return DriveApp.createFolder(ROOT_FOLDER_NAME);
}

function loadUsersDb(root) {
  const it = root.getFilesByName(USERS_FILE_NAME);
  if (!it.hasNext()) {
    const empty = { users: {}, tokens: {} };
    const f = root.createFile(USERS_FILE_NAME, JSON.stringify(empty), MimeType.PLAIN_TEXT);
    return { file: f, db: empty };
  }
  const f = it.next();
  try {
    const db = JSON.parse(f.getBlob().getDataAsString('UTF-8') || '{}');
    if (!db.users) db.users = {};
    if (!db.tokens) db.tokens = {};
    return { file: f, db };
  } catch (_) {
    const empty = { users: {}, tokens: {} };
    return { file: f, db: empty };
  }
}

function saveUsersDb(file, db) {
  file.setContent(JSON.stringify(db));
}

function hashPassword(salt, password) {
  const raw = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + password,
    Utilities.Charset.UTF_8
  );
  return raw.map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}

function pruneExpiredTokens(db) {
  const now = Date.now();
  for (const tok in db.tokens) {
    if (!db.tokens[tok] || db.tokens[tok].exp < now) {
      delete db.tokens[tok];
    }
  }
}

function getUserFromToken(db, token) {
  if (!token || typeof token !== 'string') return null;
  const rec = db.tokens[token];
  if (!rec || rec.exp < Date.now()) return null;
  const user = db.users[rec.username];
  if (!user) return null;
  return { username: rec.username, user };
}

function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function handleRegister(req) {
  const username = String(req.username || '').trim();
  const password = String(req.password || '');
  if (!USERNAME_RE.test(username)) {
    return jsonOut({ ok: false, error: '帳號只能使用 3～20 位英數字、底線或連字號' });
  }
  if (password.length < 6 || password.length > 100) {
    return jsonOut({ ok: false, error: '密碼長度需為 6～100 字元' });
  }

  return withLock(() => {
    const root = getRootFolder();
    const { file, db } = loadUsersDb(root);
    const key = username.toLowerCase();
    if (db.users[key]) {
      return jsonOut({ ok: false, error: '此帳號已被註冊，請換一個名稱或直接登入' });
    }
    const salt = Utilities.getUuid().replace(/-/g, '');
    const userFolder = root.createFolder(key);
    db.users[key] = {
      displayName: username,
      salt,
      hash: hashPassword(salt, password),
      folderId: userFolder.getId(),
      createdAt: new Date().toISOString(),
    };
    pruneExpiredTokens(db);
    const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
    db.tokens[token] = { username: key, exp: Date.now() + TOKEN_TTL_MS };
    saveUsersDb(file, db);
    return jsonOut({ ok: true, token, username });
  });
}

function handleLogin(req) {
  const username = String(req.username || '').trim();
  const password = String(req.password || '');
  if (!username || !password) {
    return jsonOut({ ok: false, error: '請輸入帳號與密碼' });
  }

  return withLock(() => {
    const root = getRootFolder();
    const { file, db } = loadUsersDb(root);
    const key = username.toLowerCase();
    const user = db.users[key];
    if (!user || hashPassword(user.salt, password) !== user.hash) {
      return jsonOut({ ok: false, error: '帳號或密碼錯誤' });
    }
    pruneExpiredTokens(db);
    const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
    db.tokens[token] = { username: key, exp: Date.now() + TOKEN_TTL_MS };
    saveUsersDb(file, db);
    return jsonOut({ ok: true, token, username: user.displayName || username });
  });
}

function handleLogout(req) {
  const token = String(req.token || '');
  if (!token) return jsonOut({ ok: true });
  return withLock(() => {
    const root = getRootFolder();
    const { file, db } = loadUsersDb(root);
    if (db.tokens[token]) {
      delete db.tokens[token];
      saveUsersDb(file, db);
    }
    return jsonOut({ ok: true });
  });
}

function handleList(req) {
  const root = getRootFolder();
  const { db } = loadUsersDb(root);
  const auth = getUserFromToken(db, req.token);
  if (!auth) return jsonOut({ ok: false, error: '登入已逾期，請重新登入', authError: true });

  const folder = DriveApp.getFolderById(auth.user.folderId);
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.isTrashed()) continue;
    files.push({
      id: f.getId(),
      name: f.getName(),
      size: f.getSize(),
      mimeType: f.getMimeType(),
      updatedAt: f.getLastUpdated().toISOString(),
    });
  }
  files.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  return jsonOut({ ok: true, username: auth.user.displayName || auth.username, files });
}

function isFileOwnedByFolder(file, folderId) {
  const parents = file.getParents();
  while (parents.hasNext()) {
    if (parents.next().getId() === folderId) return true;
  }
  return false;
}

function handleUpload(req) {
  const root = getRootFolder();
  const { db } = loadUsersDb(root);
  const auth = getUserFromToken(db, req.token);
  if (!auth) return jsonOut({ ok: false, error: '登入已逾期，請重新登入', authError: true });

  const fileName = String(req.fileName || '').replace(/[\\/:*?"<>|]/g, '_').trim().slice(0, 120);
  const base64 = String(req.base64 || '');
  const mimeType = String(req.mimeType || 'application/octet-stream');
  if (!fileName || !base64) {
    return jsonOut({ ok: false, error: '缺少檔名或檔案內容' });
  }
  const bytes = Utilities.base64Decode(base64);
  if (bytes.length > MAX_UPLOAD_BYTES) {
    return jsonOut({ ok: false, error: '檔案過大，單檔上限為 20 MB' });
  }

  const folder = DriveApp.getFolderById(auth.user.folderId);
  // 若有同名檔案則先移至垃圾桶，避免重複堆積
  const existing = folder.getFilesByName(fileName);
  while (existing.hasNext()) {
    existing.next().setTrashed(true);
  }
  const blob = Utilities.newBlob(bytes, mimeType, fileName);
  const saved = folder.createFile(blob);
  return jsonOut({
    ok: true,
    file: {
      id: saved.getId(),
      name: saved.getName(),
      size: saved.getSize(),
      mimeType: saved.getMimeType(),
      updatedAt: saved.getLastUpdated().toISOString(),
    },
  });
}

function handleDownload(req) {
  const root = getRootFolder();
  const { db } = loadUsersDb(root);
  const auth = getUserFromToken(db, req.token);
  if (!auth) return jsonOut({ ok: false, error: '登入已逾期，請重新登入', authError: true });

  const fileId = String(req.fileId || '');
  if (!fileId) return jsonOut({ ok: false, error: '缺少檔案 ID' });
  const file = DriveApp.getFileById(fileId);
  if (file.isTrashed() || !isFileOwnedByFolder(file, auth.user.folderId)) {
    return jsonOut({ ok: false, error: '找不到檔案或無存取權限' });
  }
  const blob = file.getBlob();
  return jsonOut({
    ok: true,
    name: file.getName(),
    mimeType: blob.getContentType() || 'application/octet-stream',
    base64: Utilities.base64Encode(blob.getBytes()),
  });
}

function handleDelete(req) {
  const root = getRootFolder();
  const { db } = loadUsersDb(root);
  const auth = getUserFromToken(db, req.token);
  if (!auth) return jsonOut({ ok: false, error: '登入已逾期，請重新登入', authError: true });

  const fileId = String(req.fileId || '');
  if (!fileId) return jsonOut({ ok: false, error: '缺少檔案 ID' });
  const file = DriveApp.getFileById(fileId);
  if (!isFileOwnedByFolder(file, auth.user.folderId)) {
    return jsonOut({ ok: false, error: '找不到檔案或無存取權限' });
  }
  file.setTrashed(true);
  return jsonOut({ ok: true });
}
