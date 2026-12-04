'use strict';

require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const multer = require('multer');
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const crypto = require('crypto');
const path = require('path');

const app = express();
const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 3000);
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const FRONTEND_ORIGIN = (process.env.FRONTEND_ORIGIN || '').trim().replace(/\/$/, '');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: isProduction ? { rejectUnauthorized: false } : undefined });
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID || undefined);

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
if (SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters.');
if (!ADMIN_EMAIL) throw new Error('ADMIN_EMAIL is required.');
if (isProduction && !FRONTEND_ORIGIN) throw new Error('FRONTEND_ORIGIN is required in production.');
if (isProduction && !process.env.ADMIN_PASSWORD_HASH) throw new Error('ADMIN_PASSWORD_HASH is required in production.');

const s3Configured = Boolean(process.env.S3_ENDPOINT && process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY && process.env.S3_PUBLIC_BASE_URL);
const s3 = s3Configured ? new S3Client({
  region: process.env.S3_REGION || 'auto',
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
}) : null;

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false })); // Existing site uses inline scripts; CSP hardening needs a separate frontend pass.
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && FRONTEND_ORIGIN && origin === FRONTEND_ORIGIN) {
    res.setHeader('Access-Control-Allow-Origin', FRONTEND_ORIGIN);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  }
  if (req.method === 'OPTIONS') {
    if (!origin || !FRONTEND_ORIGIN || origin !== FRONTEND_ORIGIN) return res.sendStatus(403);
    return res.sendStatus(204);
  }
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(session({
  store: new PgSession({ pool, tableName: 'user_sessions', createTableIfMissing: true }),
  name: 'biglife.sid', secret: SESSION_SECRET, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, secure: isProduction, sameSite: isProduction ? 'none' : 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 2 } });
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const clean = value => String(value || '').trim();
const emailValid = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY, name VARCHAR(100) NOT NULL, email VARCHAR(254) NOT NULL UNIQUE,
      password_hash TEXT, whatsapp VARCHAR(40), location VARCHAR(120), bio TEXT,
      avatar_url TEXT, google_sub VARCHAR(255) UNIQUE, role VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
      status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS artist_profiles (
      id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      stage_name VARCHAR(120) NOT NULL, genre VARCHAR(80), bio TEXT, location VARCHAR(120),
      image_url TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS songs (
      id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(180) NOT NULL, artist VARCHAR(120) NOT NULL, genre VARCHAR(80), bio TEXT,
      audio_url TEXT NOT NULL, cover_url TEXT NOT NULL, audio_key TEXT NOT NULL, cover_key TEXT NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'published' CHECK (status IN ('published','hidden','removed')),
      plays BIGINT NOT NULL DEFAULT 0, likes BIGINT NOT NULL DEFAULT 0, downloads BIGINT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS songs_created_at_idx ON songs(created_at DESC);
    CREATE INDEX IF NOT EXISTS songs_user_id_idx ON songs(user_id);
  `);
  if (process.env.ADMIN_PASSWORD_HASH) {
    await pool.query(`INSERT INTO users(name,email,password_hash,role,status)
      VALUES('BIG LIFE Administrator',$1,$2,'admin','active')
      ON CONFLICT(email) DO UPDATE SET role='admin', status='active', password_hash=COALESCE(users.password_hash, EXCLUDED.password_hash), updated_at=NOW()`,
      [ADMIN_EMAIL, process.env.ADMIN_PASSWORD_HASH]);
  } else {
    await pool.query(`INSERT INTO users(name,email,role,status) VALUES('BIG LIFE Administrator',$1,'admin','active') ON CONFLICT(email) DO UPDATE SET role='admin',status='active',updated_at=NOW()`, [ADMIN_EMAIL]);
  }
}

function establishSession(req, userId) {
  return new Promise((resolve, reject) => req.session.regenerate(err => {
    if (err) return reject(err);
    req.session.userId = userId;
    req.session.save(saveErr => saveErr ? reject(saveErr) : resolve());
  }));
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, whatsapp: user.whatsapp, location: user.location,
    bio: user.bio, avatarUrl: user.avatar_url, role: user.role, status: user.status, createdAt: user.created_at };
}
async function currentUser(req) {
  if (!req.session.userId) return null;
  const result = await pool.query('SELECT * FROM users WHERE id=$1', [req.session.userId]);
  const user = result.rows[0];
  if (!user || user.status !== 'active') { req.session.destroy(() => {}); return null; }
  return user;
}
const requireAuth = asyncRoute(async (req, res, next) => {
  const user = await currentUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
  req.user = user; next();
});
const requireAdmin = [requireAuth, (req, res, next) => {
  if (req.user.role !== 'admin' || req.user.email.toLowerCase() !== ADMIN_EMAIL) return res.status(403).json({ error: 'Administrator access required.' });
  next();
}];
function sameOrigin(req, res, next) {
  if (!['POST','PUT','PATCH','DELETE'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return isProduction ? res.status(403).json({ error: 'Request origin is required.' }) : next();
  try {
    if (FRONTEND_ORIGIN ? origin !== FRONTEND_ORIGIN : new URL(origin).host !== req.get('host')) return res.status(403).json({ error: 'Request origin not allowed.' });
  } catch { return res.status(403).json({ error: 'Invalid request origin.' }); }
  next();
}
app.use('/api', sameOrigin);
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many sign-in attempts. Please wait and try again.' } });
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/google', authLimiter);

app.get('/api/health', asyncRoute(async (_req, res) => {
  await pool.query('SELECT 1'); res.json({ ok: true, database: 'connected' });
}));
app.get('/api/auth/me', asyncRoute(async (req, res) => {
  const user = await currentUser(req); res.json({ user: user ? publicUser(user) : null });
}));
app.post('/api/auth/register', asyncRoute(async (req, res) => {
  const name = clean(req.body.name), email = clean(req.body.email).toLowerCase(), password = String(req.body.password || '');
  const whatsapp = clean(req.body.whatsapp), location = clean(req.body.location), bio = clean(req.body.bio).slice(0,2000);
  if (!name || name.length > 100 || !emailValid(email) || password.length < 10 || password.length > 200) return res.status(400).json({ error: 'Enter a name, valid email, and password of at least 10 characters.' });
  const hash = await bcrypt.hash(password, 12);
  try {
    const result = await pool.query(`INSERT INTO users(name,email,password_hash,whatsapp,location,bio,role,status)
      VALUES($1,$2,$3,$4,$5,$6,'member','active') RETURNING *`, [name,email,hash,whatsapp,location,bio]);
    await establishSession(req, result.rows[0].id); res.status(201).json({ user: publicUser(result.rows[0]) });
  } catch (e) { if (e.code === '23505') return res.status(409).json({ error: 'An account with that email already exists.' }); throw e; }
}));
app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const email = clean(req.body.email).toLowerCase(), password = String(req.body.password || '');
  const result = await pool.query('SELECT * FROM users WHERE email=$1', [email]); const user = result.rows[0];
  if (!user || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
  if (user.status !== 'active') return res.status(403).json({ error: 'This account is restricted. Contact BIG LIFE ENTERTAINMENT.' });
  await establishSession(req, user.id); res.json({ user: publicUser(user) });
}));
app.post('/api/auth/google', asyncRoute(async (req, res) => {
  if (!GOOGLE_CLIENT_ID) return res.status(503).json({ error: 'Google sign-in is not configured on the server.' });
  const credential = clean(req.body.credential);
  if (!credential) return res.status(400).json({ error: 'Google credential is required.' });
  const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
  const p = ticket.getPayload();
  if (!p || !p.sub || !p.email || !p.email_verified) return res.status(401).json({ error: 'Google account could not be verified.' });
  const email = p.email.toLowerCase();
  let result = await pool.query('SELECT * FROM users WHERE email=$1 OR google_sub=$2 LIMIT 1', [email,p.sub]);
  let user = result.rows[0];
  if (user && user.status !== 'active') return res.status(403).json({ error: 'This account is restricted.' });
  if (!user) {
    result = await pool.query(`INSERT INTO users(name,email,google_sub,avatar_url,role,status) VALUES($1,$2,$3,$4,'member','active') RETURNING *`,
      [clean(p.name) || email.split('@')[0],email,p.sub,p.picture || null]); user = result.rows[0];
  } else if (!user.google_sub) {
    result = await pool.query('UPDATE users SET google_sub=$1, avatar_url=COALESCE(avatar_url,$2), updated_at=NOW() WHERE id=$3 RETURNING *', [p.sub,p.picture || null,user.id]); user = result.rows[0];
  }
  await establishSession(req, user.id); res.json({ user: publicUser(user) });
}));
app.post('/api/auth/logout', (req, res) => req.session.destroy(err => {
  if (err) return res.status(500).json({ error: 'Could not sign out.' });
  res.clearCookie('biglife.sid', { httpOnly: true, secure: isProduction, sameSite: isProduction ? 'none' : 'lax' }); res.json({ ok: true });
}));

app.get('/api/songs', asyncRoute(async (_req,res) => {
  const r = await pool.query(`SELECT s.id AS "_id",s.title,s.artist,s.genre,s.bio,s.audio_url AS audio,s.cover_url AS cover,s.plays,s.likes,s.downloads,s.created_at AS "createdAt",u.name AS "uploader"
    FROM songs s JOIN users u ON u.id=s.user_id WHERE s.status='published' ORDER BY s.created_at DESC`);
  res.json(r.rows);
}));
app.post('/api/upload-song', requireAuth, upload.fields([{name:'audio',maxCount:1},{name:'cover',maxCount:1}]), asyncRoute(async (req,res) => {
  if (!s3) return res.status(503).json({ error: 'Shared music storage is not configured yet. Set the S3-compatible storage variables before enabling uploads.' });
  const audio = req.files?.audio?.[0], cover = req.files?.cover?.[0];
  if (!audio || !cover) return res.status(400).json({ error: 'Both audio and cover artwork are required.' });
  if (!/\.(mp3|wav)$/i.test(audio.originalname)) return res.status(400).json({ error: 'Upload an MP3 or WAV audio file.' });
  if (!/^image\/(jpeg|png|webp)$/.test(cover.mimetype) || !/\.(jpe?g|png|webp)$/i.test(cover.originalname)) return res.status(400).json({ error: 'Cover must be JPG, PNG, or WebP.' });
  if (!clean(req.body.title) || !clean(req.body.artist)) return res.status(400).json({ error: 'Song title and artist are required.' });
  const safeExt = name => path.extname(name).toLowerCase().replace(/[^.a-z0-9]/g,'');
  const prefix = `music/${req.user.id}/${crypto.randomUUID()}`;
  const audioKey = `${prefix}${safeExt(audio.originalname) || '.mp3'}`, coverKey = `${prefix}-cover${safeExt(cover.originalname) || '.jpg'}`;
  const bucket = process.env.S3_BUCKET, base = (process.env.S3_PUBLIC_BASE_URL || '').replace(/\/$/,'');
  await s3.send(new PutObjectCommand({Bucket:bucket,Key:audioKey,Body:audio.buffer,ContentType:audio.mimetype}));
  try { await s3.send(new PutObjectCommand({Bucket:bucket,Key:coverKey,Body:cover.buffer,ContentType:cover.mimetype})); }
  catch(e) { await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:audioKey})).catch(()=>{}); throw e; }
  const audioUrl = `${base}/${audioKey}`, coverUrl = `${base}/${coverKey}`;
  try {
    const r = await pool.query(`INSERT INTO songs(user_id,title,artist,genre,bio,audio_url,cover_url,audio_key,cover_key)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id AS "_id",title,artist,genre,bio,audio_url AS audio,cover_url AS cover,plays,likes,downloads,created_at AS "createdAt"`,
      [req.user.id,clean(req.body.title),clean(req.body.artist),clean(req.body.genre),clean(req.body.bio),audioUrl,coverUrl,audioKey,coverKey]);
    res.status(201).json({success:true,song:r.rows[0]});
  } catch(e) { await Promise.all([audioKey,coverKey].map(Key=>s3.send(new DeleteObjectCommand({Bucket:bucket,Key})).catch(()=>{}))); throw e; }
}));
app.get('/api/artists/:userId', asyncRoute(async (req,res) => {
  const r = await pool.query(`SELECT u.id,u.name,u.avatar_url AS "avatarUrl",p.stage_name AS "stageName",p.genre,p.bio,p.location,p.image_url AS "imageUrl"
    FROM users u LEFT JOIN artist_profiles p ON p.user_id=u.id WHERE u.id=$1 AND u.status='active'`, [req.params.userId]);
  if (!r.rowCount) return res.status(404).json({error:'Artist not found.'}); res.json(r.rows[0]);
}));
app.put('/api/artists/me', requireAuth, asyncRoute(async (req,res) => {
  const stageName=clean(req.body.stageName), genre=clean(req.body.genre), bio=clean(req.body.bio), location=clean(req.body.location);
  if (!stageName || stageName.length>120) return res.status(400).json({error:'Artist/stage name is required.'});
  const r=await pool.query(`INSERT INTO artist_profiles(user_id,stage_name,genre,bio,location) VALUES($1,$2,$3,$4,$5)
    ON CONFLICT(user_id) DO UPDATE SET stage_name=EXCLUDED.stage_name,genre=EXCLUDED.genre,bio=EXCLUDED.bio,location=EXCLUDED.location,updated_at=NOW()
    RETURNING *`,[req.user.id,stageName,genre,bio,location]); res.json({profile:r.rows[0]});
}));
app.get('/api/admin/users', requireAdmin, asyncRoute(async (_req,res)=>{
  const r=await pool.query('SELECT id,name,email,whatsapp,location,role,status,created_at FROM users ORDER BY created_at DESC'); res.json(r.rows);
}));
app.patch('/api/admin/users/:id/status', requireAdmin, asyncRoute(async (req,res)=>{
  const status=req.body.status; if(!['active','blocked'].includes(status)) return res.status(400).json({error:'Status must be active or blocked.'});
  if(String(req.params.id)===String(req.user.id)) return res.status(400).json({error:'You cannot block your own administrator account.'});
  const r=await pool.query('UPDATE users SET status=$1,updated_at=NOW() WHERE id=$2 AND role<>\'admin\' RETURNING id,status',[status,req.params.id]);
  if(!r.rowCount) return res.status(404).json({error:'Member not found or cannot be modified.'}); res.json({user:r.rows[0]});
}));
app.delete('/api/admin/users/:id', requireAdmin, asyncRoute(async (req,res)=>{
  const r=await pool.query('DELETE FROM users WHERE id=$1 AND role<>\'admin\' RETURNING id',[req.params.id]);
  if(!r.rowCount) return res.status(404).json({error:'Member not found or cannot be deleted.'}); res.json({ok:true});
}));
app.patch('/api/admin/songs/:id/status', requireAdmin, asyncRoute(async (req,res)=>{
  const status=req.body.status; if(!['published','hidden','removed'].includes(status)) return res.status(400).json({error:'Invalid song status.'});
  const r=await pool.query('UPDATE songs SET status=$1 WHERE id=$2 RETURNING id,status',[status,req.params.id]);
  if(!r.rowCount) return res.status(404).json({error:'Song not found.'}); res.json({song:r.rows[0]});
}));

// Backend is deployed as a separate Render Web Service; do not expose project source files.
app.get('/', (_req,res)=>res.json({ service: 'BIG LIFE ENTERTAINMENT API', status: 'online' }));
app.use((err,_req,res,_next)=>{
  console.error('Request failed:', err.message);
  if (err instanceof multer.MulterError) return res.status(400).json({error:err.code==='LIMIT_FILE_SIZE'?'File is too large.':'Invalid upload.'});
  res.status(500).json({error:isProduction?'Something went wrong. Please try again.':err.message});
});

migrate().then(()=>app.listen(PORT,()=>console.log(`BIG LIFE backend listening on ${PORT}`)))
  .catch(err=>{console.error('Startup failed:',err);process.exit(1);});
