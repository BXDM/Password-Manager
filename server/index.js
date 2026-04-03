import express from 'express';
import cors from 'cors';
import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  createVerifier,
  decryptPasswordField,
  deriveKey,
  encryptPasswordField,
  randomSalt,
  verifyVerifier,
  PBKDF2_ITERATIONS,
} from './crypto.js';
import { createSession, getSessionKey, revokeSession } from './vault-session.js';
import { normalizePasswordBody } from './body.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'passwords.db');
const PORT = process.env.PORT || 3001;

const app = express();
app.use(cors());
app.use(express.json());

const db = new sqlite3.Database(DB_PATH);

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function getBearerToken(req) {
  const h = req.headers.authorization;
  if (h && /^Bearer\s+/i.test(h)) return h.replace(/^Bearer\s+/i, '').trim();
  return req.headers['x-vault-token'] || '';
}

async function requireVaultReady(req, res, next) {
  try {
    const settings = await get('SELECT * FROM vault_settings WHERE id = 1');
    if (!settings) {
      return res.status(403).json({
        error: '请先完成主密码初始化',
        code: 'NOT_INITIALIZED',
      });
    }
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({
        error: '需要先解锁保险库',
        code: 'LOCKED',
      });
    }
    const key = getSessionKey(token);
    if (!key) {
      return res.status(401).json({
        error: '会话已过期，请重新解锁',
        code: 'SESSION_EXPIRED',
      });
    }
    req.vaultKey = key;
    next();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '服务器错误' });
  }
}

function rowToClient(row, key) {
  return {
    ...row,
    password: decryptPasswordField(row.password, key),
  };
}

async function migratePasswordsColumns() {
  const alters = [
    "ALTER TABLE passwords ADD COLUMN account TEXT DEFAULT ''",
    "ALTER TABLE passwords ADD COLUMN phone TEXT DEFAULT ''",
    'ALTER TABLE passwords ADD COLUMN login_use_account INTEGER DEFAULT 0',
    'ALTER TABLE passwords ADD COLUMN login_use_username INTEGER DEFAULT 0',
    'ALTER TABLE passwords ADD COLUMN login_use_phone INTEGER DEFAULT 0',
  ];
  for (const sql of alters) {
    await new Promise((resolve) => {
      db.run(sql, (err) => {
        if (err && !String(err.message).includes('duplicate column')) {
          console.error(sql, err);
        }
        resolve();
      });
    });
  }
}

async function initDb() {
  await run(`
    CREATE TABLE IF NOT EXISTS passwords (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      account TEXT DEFAULT '',
      username TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      login_use_account INTEGER DEFAULT 0,
      login_use_username INTEGER DEFAULT 0,
      login_use_phone INTEGER DEFAULT 0,
      password TEXT NOT NULL,
      url TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  await migratePasswordsColumns();
  await run(`
    CREATE TABLE IF NOT EXISTS vault_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      key_salt TEXT NOT NULL,
      verifier TEXT NOT NULL,
      iterations INTEGER NOT NULL
    )
  `);
}

const MIN_MASTER_LEN = 8;

app.get('/api/vault/status', async (_req, res) => {
  try {
    const row = await get('SELECT 1 FROM vault_settings WHERE id = 1');
    res.json({ initialized: !!row });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '读取失败' });
  }
});

app.post('/api/vault/setup', async (req, res) => {
  try {
    const existing = await get('SELECT 1 FROM vault_settings WHERE id = 1');
    if (existing) {
      return res.status(400).json({ error: '保险库已初始化，请使用解锁' });
    }
    const { masterPassword } = req.body;
    if (!masterPassword || typeof masterPassword !== 'string') {
      return res.status(400).json({ error: '请设置主密码' });
    }
    if (masterPassword.length < MIN_MASTER_LEN) {
      return res.status(400).json({ error: `主密码至少 ${MIN_MASTER_LEN} 位` });
    }

    const salt = randomSalt();
    const key = deriveKey(masterPassword, salt);
    const verifier = createVerifier(key);

    await run(
      `INSERT INTO vault_settings (id, key_salt, verifier, iterations) VALUES (1, ?, ?, ?)`,
      [salt.toString('hex'), verifier, PBKDF2_ITERATIONS]
    );

    const rows = await all('SELECT id, password FROM passwords');
    for (const row of rows) {
      const pwd = row.password;
      if (!pwd.startsWith('v1:')) {
        const enc = encryptPasswordField(pwd, key);
        await run('UPDATE passwords SET password = ? WHERE id = ?', [enc, row.id]);
      }
    }

    const token = createSession(key);
    res.json({ token });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '初始化失败' });
  }
});

app.post('/api/vault/unlock', async (req, res) => {
  try {
    const settings = await get('SELECT * FROM vault_settings WHERE id = 1');
    if (!settings) {
      return res.status(400).json({ error: '请先初始化保险库' });
    }
    const { masterPassword } = req.body;
    if (!masterPassword || typeof masterPassword !== 'string') {
      return res.status(400).json({ error: '请输入主密码' });
    }

    const salt = Buffer.from(settings.key_salt, 'hex');
    const key = deriveKey(masterPassword, salt);
    if (!verifyVerifier(settings.verifier, key)) {
      return res.status(401).json({ error: '主密码错误' });
    }

    const token = createSession(key);
    res.json({ token });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '解锁失败' });
  }
});

app.post('/api/vault/lock', (req, res) => {
  const token = getBearerToken(req);
  revokeSession(token);
  res.status(204).send();
});

app.get('/api/passwords', requireVaultReady, async (req, res) => {
  try {
    const rows = await all(
      `SELECT id, title, account, username, phone, login_use_account, login_use_username, login_use_phone,
              password, url, notes, created_at, updated_at
       FROM passwords ORDER BY updated_at DESC`
    );
    res.json(rows.map((r) => rowToClient(r, req.vaultKey)));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '读取失败' });
  }
});

app.get('/api/passwords/:id', requireVaultReady, async (req, res) => {
  try {
    const row = await get(
      `SELECT id, title, account, username, phone, login_use_account, login_use_username, login_use_phone,
              password, url, notes, created_at, updated_at
       FROM passwords WHERE id = ?`,
      [req.params.id]
    );
    if (!row) return res.status(404).json({ error: '未找到' });
    res.json(rowToClient(row, req.vaultKey));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '读取失败' });
  }
});

app.post('/api/passwords', requireVaultReady, async (req, res) => {
  try {
    const {
      title,
      account,
      username,
      phone,
      login_use_account,
      login_use_username,
      login_use_phone,
      password: pwd,
      url,
      notes,
    } = normalizePasswordBody(req.body);
    if (!title || !pwd) {
      return res.status(400).json({ error: '标题和密码不能为空' });
    }
    const enc = encryptPasswordField(pwd, req.vaultKey);
    const now = new Date().toISOString();
    const result = await run(
      `INSERT INTO passwords (title, account, username, phone, login_use_account, login_use_username, login_use_phone,
                              password, url, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title,
        account,
        username,
        phone,
        login_use_account,
        login_use_username,
        login_use_phone,
        enc,
        url,
        notes,
        now,
        now,
      ]
    );
    const row = await get('SELECT * FROM passwords WHERE id = ?', [result.lastID]);
    res.status(201).json(rowToClient(row, req.vaultKey));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '创建失败' });
  }
});

app.put('/api/passwords/:id', requireVaultReady, async (req, res) => {
  try {
    const {
      title,
      account,
      username,
      phone,
      login_use_account,
      login_use_username,
      login_use_phone,
      password: pwd,
      url,
      notes,
    } = normalizePasswordBody(req.body);
    if (!title || !pwd) {
      return res.status(400).json({ error: '标题和密码不能为空' });
    }
    const existing = await get('SELECT id FROM passwords WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: '未找到' });
    const enc = encryptPasswordField(pwd, req.vaultKey);
    const now = new Date().toISOString();
    await run(
      `UPDATE passwords SET title = ?, account = ?, username = ?, phone = ?,
              login_use_account = ?, login_use_username = ?, login_use_phone = ?,
              password = ?, url = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      [
        title,
        account,
        username,
        phone,
        login_use_account,
        login_use_username,
        login_use_phone,
        enc,
        url,
        notes,
        now,
        req.params.id,
      ]
    );
    const row = await get('SELECT * FROM passwords WHERE id = ?', [req.params.id]);
    res.json(rowToClient(row, req.vaultKey));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '更新失败' });
  }
});

app.delete('/api/passwords/:id', requireVaultReady, async (req, res) => {
  try {
    const existing = await get('SELECT id FROM passwords WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: '未找到' });
    await run('DELETE FROM passwords WHERE id = ?', [req.params.id]);
    res.status(204).send();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '删除失败' });
  }
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`API: http://localhost:${PORT}`);
    });
  })
  .catch((e) => {
    console.error('数据库初始化失败', e);
    process.exit(1);
  });
