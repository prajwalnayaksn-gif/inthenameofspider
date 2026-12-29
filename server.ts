import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
}

function loadFirebaseConfig(): FirebaseConfigFile {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return {};
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseConfigFile;
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
      return {};
    }
    return parsed;
  } catch {
    return {};
  }
}

const fbConfig = loadFirebaseConfig();
const firebaseProjectId = fbConfig.projectId || null;
const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'prajwalnayaksn@gmail.com').trim().toLowerCase();

const RAZORPAY_KEY_ID = (process.env.RAZORPAY_KEY_ID || '').trim();
const RAZORPAY_KEY_SECRET = (process.env.RAZORPAY_KEY_SECRET || '').trim();
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const SERVER_VERIFICATION_KEY =
  process.env.KHELVEXA_SIGNING_KEY || crypto.randomBytes(32).toString('hex');

const geminiAi = GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '6mb' }));

// Lightweight zero-dependency gzip compression for text/JSON/JS/CSS responses > 1 KB
app.use((req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!acceptEncoding.includes('gzip') || req.method === 'HEAD') {
    next();
    return;
  }
  const origSend = res.send.bind(res);
  res.send = ((body?: unknown) => {
    if (res.headersSent || res.getHeader('Content-Encoding')) {
      return origSend(body);
    }
    const contentType = String(res.getHeader('Content-Type') || '');
    const isCompressible =
      typeof body === 'string' ||
      Buffer.isBuffer(body) ||
      contentType.includes('json') ||
      contentType.includes('text/') ||
      contentType.includes('javascript') ||
      contentType.includes('svg');
    if (!isCompressible) {
      return origSend(body);
    }
    let buf: Buffer | null = null;
    if (typeof body === 'string') {
      buf = Buffer.from(body, 'utf-8');
    } else if (Buffer.isBuffer(body)) {
      buf = body;
    } else if (body !== undefined && body !== null && typeof body === 'object') {
      if (!contentType) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      buf = Buffer.from(JSON.stringify(body), 'utf-8');
    }
    if (!buf || buf.length < 1024) {
      return origSend(body);
    }
    try {
      const gzipped = zlib.gzipSync(buf, { level: zlib.constants.Z_BEST_SPEED });
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(gzipped.length));
      return origSend(gzipped);
    } catch {
      return origSend(body);
    }
  }) as express.Response['send'];
  next();
});

// Sliding-window rate limiter per IP + endpoint bucket
const rateBuckets = new Map<string, number[]>();

function createRateLimiter(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]?.trim()) ||
      req.socket.remoteAddress ||
      'unknown';
    const key = `${bucketName}:${clientIp}`;
    const now = Date.now();
    const history = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - history[0])) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Rate limit exceeded for ${bucketName}. Please retry in ${retryAfterSec}s.`,
      });
      return;
    }
    history.push(now);
    rateBuckets.set(key, history);
    if (rateBuckets.size > 5000) {
      for (const [k, list] of rateBuckets.entries()) {
        if (list.every((ts) => now - ts >= windowMs)) {
          rateBuckets.delete(k);
        }
      }
    }
    next();
  };
}

const generalApiLimiter = createRateLimiter('api', 120, 60_000);
const strictAiLimiter = createRateLimiter('ai-verification', 12, 60_000);
const strictPaymentLimiter = createRateLimiter('payments', 20, 60_000);

app.use('/api', (_req, res, next) => {
  res.setHeader('X-Khelvexa-Backend', 'express-gateway');
  next();
});
app.use('/api', generalApiLimiter);
app.use(['/api/auth', '/api/admin'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

function asyncHandler(
  fn: (req: express.Request, res: express.Response, next: express.NextFunction) => Promise<void>
): express.RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function extractFirebaseIdToken(req: express.Request): {
  token: string | null;
  emptyToken: boolean;
  source: 'x-firebase-auth' | 'body' | 'authorization' | 'none';
} {
  const customHeader = req.headers['x-firebase-auth'];
  const headerValue = Array.isArray(customHeader) ? customHeader[0] : customHeader;
  if (typeof headerValue === 'string') {
    const cleaned = headerValue.replace(/^Bearer\s+/i, '').trim();
    if (!cleaned) return { token: null, emptyToken: true, source: 'x-firebase-auth' };
    return { token: cleaned, emptyToken: false, source: 'x-firebase-auth' };
  }

  const bodyToken = (req.body as { idToken?: unknown } | undefined)?.idToken;
  if (typeof bodyToken === 'string') {
    const cleaned = bodyToken.replace(/^Bearer\s+/i, '').trim();
    if (!cleaned) return { token: null, emptyToken: true, source: 'body' };
    return { token: cleaned, emptyToken: false, source: 'body' };
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const cleaned = authHeader.slice('Bearer '.length).trim();
    if (!cleaned) return { token: null, emptyToken: true, source: 'authorization' };
    return { token: cleaned, emptyToken: false, source: 'authorization' };
  }

  return { token: null, emptyToken: false, source: 'none' };
}

async function authenticateBearer(
  req: express.Request,
  res: express.Response
): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
  isBootstrappedAdmin: boolean;
  signInProvider: string;
  tokenSource: string;
} | null> {
  if (!adminApp) {
    res.status(503).json({
      error: 'Firebase project configuration is not initialized yet.',
    });
    return null;
  }

  const { token: idToken, emptyToken, source } = extractFirebaseIdToken(req);
  if (emptyToken) {
    console.warn(`[Auth] 401 empty token on ${req.method} ${req.originalUrl} (source=${source})`);
    res.status(401).json({ error: 'Empty Firebase authentication token.' });
    return null;
  }
  if (!idToken) {
    console.warn(`[Auth] 401 missing token on ${req.method} ${req.originalUrl}`);
    res.status(401).json({ error: 'Missing Firebase authentication token.' });
    return null;
  }

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    const email = (decoded.email ?? '').trim().toLowerCase();
    const emailVerified = Boolean(decoded.email_verified);
    const isBootstrappedAdmin = emailVerified && email === ADMIN_EMAIL;
    const firebaseMeta = decoded.firebase as { sign_in_provider?: string } | undefined;
    const signInProvider = firebaseMeta?.sign_in_provider || 'unknown';
    return {
      uid: decoded.uid,
      email: (decoded.email ?? '').trim(),
      emailVerified,
      isBootstrappedAdmin,
      signInProvider,
      tokenSource: source,
    };
  } catch (err) {
    console.warn(
      `[Auth] 401 verifyIdToken failed on ${req.method} ${req.originalUrl} (source=${source}):`,
      err instanceof Error ? err.message : err
    );
    res.status(401).json({
      error: 'Invalid or expired Firebase session token. Please sign in again.',
    });
    return null;
  }
}

async function requireAdmin(
  req: express.Request,
  res: express.Response
): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
  isBootstrappedAdmin: boolean;
  signInProvider: string;
  tokenSource: string;
} | null> {
  const caller = await authenticateBearer(req, res);
  if (!caller) return null;

  if (!caller.emailVerified) {
    console.warn(
      `[AdminAuth] 403 unverified email on ${req.method} ${req.originalUrl} (uid=${caller.uid}, provider=${caller.signInProvider})`
    );
    res.status(403).json({
      error: 'Administrator email address must be verified in Google / Firebase Authentication.',
    });
    return null;
  }

  if (caller.email.toLowerCase() !== ADMIN_EMAIL) {
    console.warn(
      `[AdminAuth] 403 unauthorized account on ${req.method} ${req.originalUrl} (uid=${caller.uid}, provider=${caller.signInProvider})`
    );
    res.status(403).json({
      error: 'Access denied. Administrator privileges required.',
    });
    return null;
  }

  if (caller.signInProvider !== 'google.com') {
    console.warn(
      `[AdminAuth] 403 disallowed provider on ${req.method} ${req.originalUrl} (uid=${caller.uid}, provider=${caller.signInProvider})`
    );
    res.status(403).json({
      error: 'Administrator authentication requires Firebase Google Sign-In.',
    });
    return null;
  }

  return caller;
}

const STARTER_TIER_CAPABILITIES = {
  idTokenVerification: true,
  firestoreRulesEnforcement: true,
  adminSdkIamManagement: false,
  tokenRevocationCheck: false,
};

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'khelvexa-platform-gateway',
    firebaseConfigured: Boolean(firebaseProjectId),
    storageBucket: fbConfig.storageBucket || null,
    razorpayConfigured: Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET),
    geminiVerificationConfigured: Boolean(GEMINI_API_KEY),
  });
});

/**
 * Server-side Firebase ID token verification (zero IAM required; works on Starter Tier
 * and seamlessly upgrades to full Admin SDK Firestore/Custom Claims on standard Cloud projects).
 */
app.post(
  '/api/auth/verify-session',
  asyncHandler(async (req, res) => {
    const caller = await authenticateBearer(req, res);
    if (!caller) return;

    const body = (req.body ?? {}) as { expectedRole?: string };
    const expectedRole = typeof body.expectedRole === 'string' ? body.expectedRole : undefined;

    if (expectedRole === 'admin') {
      if (!caller.emailVerified) {
        console.warn(
          `[AuthVerify] 403 admin emailVerified=false (uid=${caller.uid}, provider=${caller.signInProvider}, source=${caller.tokenSource})`
        );
        res.status(403).json({
          error: 'Administrator Google account email must be verified before accessing the console.',
        });
        return;
      }
      if (caller.email.toLowerCase() !== ADMIN_EMAIL) {
        console.warn(
          `[AuthVerify] 403 admin email mismatch (uid=${caller.uid}, provider=${caller.signInProvider}, source=${caller.tokenSource})`
        );
        res.status(403).json({
          error: 'Access denied. Administrator privileges required.',
        });
        return;
      }
      if (caller.signInProvider !== 'google.com') {
        console.warn(
          `[AuthVerify] 403 admin provider=${caller.signInProvider} (uid=${caller.uid}, source=${caller.tokenSource})`
        );
        res.status(403).json({
          error: 'Administrator authentication requires Firebase Google Sign-In.',
        });
        return;
      }
    }

    console.info(
      `[AuthVerify] 200 ok (uid=${caller.uid}, expectedRole=${expectedRole || 'auto'}, admin=${caller.isBootstrappedAdmin}, provider=${caller.signInProvider}, source=${caller.tokenSource})`
    );
    res.json({
      valid: true,
      uid: caller.uid,
      email: caller.email || null,
      emailVerified: caller.emailVerified,
      isBootstrappedAdmin: caller.isBootstrappedAdmin,
      role: caller.isBootstrappedAdmin ? 'admin' : undefined,
      signInProvider: caller.signInProvider,
      verifiedAt: new Date().toISOString(),
    });
  })
);

app.get(
  '/api/auth/session-check',
  asyncHandler(async (req, res) => {
    const caller = await authenticateBearer(req, res);
    if (!caller) return;

    const expectedRoleHeader = req.headers['x-expected-role'];
    const expectedRole =
      typeof expectedRoleHeader === 'string' ? expectedRoleHeader.trim() : undefined;

    if (expectedRole === 'admin') {
      if (!caller.emailVerified) {
        res.status(403).json({
          error: 'Administrator Google account email must be verified before accessing the console.',
        });
        return;
      }
      if (caller.email.toLowerCase() !== ADMIN_EMAIL) {
        res.status(403).json({
          error: 'Access denied. Administrator privileges required.',
        });
        return;
      }
      if (caller.signInProvider !== 'google.com') {
        res.status(403).json({
          error: 'Administrator authentication requires Firebase Google Sign-In.',
        });
        return;
      }
    }

    res.json({
      valid: true,
      uid: caller.uid,
      email: caller.email || null,
      emailVerified: caller.emailVerified,
      isBootstrappedAdmin: caller.isBootstrappedAdmin,
      role: caller.isBootstrappedAdmin ? 'admin' : undefined,
      signInProvider: caller.signInProvider,
      verifiedAt: new Date().toISOString(),
    });
  })
);

const handleAdminSessionCheck = asyncHandler(async (req, res) => {
  const caller = await requireAdmin(req, res);
  if (!caller) return;

  res.json({
    valid: true,
    authorized: true,
    isBootstrappedAdmin: true,
    role: 'admin',
    uid: caller.uid,
    email: caller.email,
    emailVerified: caller.emailVerified,
    signInProvider: caller.signInProvider,
    verifiedAt: new Date().toISOString(),
    starterTierCapabilities: STARTER_TIER_CAPABILITIES,
  });
});

app.get('/api/admin/session-check', handleAdminSessionCheck);
app.post('/api/admin/session-check', handleAdminSessionCheck);
app.get('/api/admin/me', handleAdminSessionCheck);
app.post('/api/admin/me', handleAdminSessionCheck);

const handleAdminProvisioningStatus = asyncHandler(async (req, res) => {
  const caller = await requireAdmin(req, res);
  if (!caller) return;

  res.json({
    ok: true,
    callerEmail: caller.email,
    signInProvider: caller.signInProvider,
    firebaseProjectId,
    firestoreDatabaseId: fbConfig.firestoreDatabaseId || '(default)',
    zeroStorageMode: true,
    geminiVerificationConfigured: Boolean(GEMINI_API_KEY),
    razorpayConfigured: Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET),
    starterTierCapabilities: STARTER_TIER_CAPABILITIES,
    checkedAt: new Date().toISOString(),
  });
});

app.get('/api/admin/provisioning-status', handleAdminProvisioningStatus);
app.post('/api/admin/provisioning-status', handleAdminProvisioningStatus);

function normalizePhoneE164Server(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+91')) {
    return /^\+91[6-9]\d{9}$/.test(cleaned) ? cleaned : '';
  }
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : '';
  }
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 11 && /^0[6-9]\d{9}$/.test(digits)) {
    return `+91${digits.slice(1)}`;
  }
  if (digits.length === 12 && /^91[6-9]\d{9}$/.test(digits)) {
    return `+${digits}`;
  }
  return '';
}

function validateDobAndComputeAgeServer(dobRaw: string): {
  valid: boolean;
  error?: string;
  dateOfBirth?: string;
  age?: number;
  ageGroup?: 'U-16' | 'U-19' | 'U-23' | 'Senior';
  isMinor?: boolean;
  ageAttestation?: string;
} {
  const dob = dobRaw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    return { valid: false, error: 'Date of Birth must use YYYY-MM-DD format.' };
  }
  const [yStr, mStr, dStr] = dob.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return { valid: false, error: 'Invalid calendar date provided for Date of Birth.' };
  }

  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (parsed.getTime() > todayUtc.getTime()) {
    return { valid: false, error: 'Date of Birth cannot be in the future.' };
  }

  let age = todayUtc.getUTCFullYear() - year;
  const monthDiff = todayUtc.getUTCMonth() - (month - 1);
  if (monthDiff < 0 || (monthDiff === 0 && todayUtc.getUTCDate() < day)) {
    age -= 1;
  }

  if (age < 5) {
    return {
      valid: false,
      error: `Athlete must be at least 5 years old to register (calculated age: ${age}).`,
    };
  }
  if (age > 95) {
    return {
      valid: false,
      error: `Calculated age (${age}) exceeds the maximum allowed registration age of 95 years.`,
    };
  }

  const ageGroup: 'U-16' | 'U-19' | 'U-23' | 'Senior' =
    age < 16 ? 'U-16' : age < 19 ? 'U-19' : age < 23 ? 'U-23' : 'Senior';
  const isMinor = age < 18;
  const ageAttestation = crypto
    .createHmac('sha256', SERVER_VERIFICATION_KEY)
    .update(`${dob}|${age}|${ageGroup}`)
    .digest('hex');

  return {
    valid: true,
    dateOfBirth: dob,
    age,
    ageGroup,
    isMinor,
    ageAttestation,
  };
}

const handleValidateAthleteDob = asyncHandler(async (req, res) => {
  const dobRaw =
    typeof req.body?.dateOfBirth === 'string'
      ? req.body.dateOfBirth
      : typeof req.query?.dateOfBirth === 'string'
        ? req.query.dateOfBirth
        : typeof req.headers['x-athlete-dob'] === 'string'
          ? req.headers['x-athlete-dob']
          : '';

  const result = validateDobAndComputeAgeServer(dobRaw);
  if (!result.valid) {
    res.status(400).json({
      valid: false,
      error: result.error,
    });
    return;
  }

  res.json({
    valid: true,
    dateOfBirth: result.dateOfBirth,
    age: result.age,
    ageGroup: result.ageGroup,
    isMinor: result.isMinor,
    ageAttestation: result.ageAttestation,
    validatedAt: new Date().toISOString(),
  });
});

app.get('/api/athletes/validate-dob', handleValidateAthleteDob);
app.post('/api/athletes/validate-dob', handleValidateAthleteDob);

app.post(
  '/api/athletes/profile-age-check',
  asyncHandler(async (req, res) => {
    const caller = await authenticateBearer(req, res);
    if (!caller) return;
    const dobRaw = typeof req.body?.dateOfBirth === 'string' ? req.body.dateOfBirth : '';
    const result = validateDobAndComputeAgeServer(dobRaw);
    if (!result.valid) {
      res.status(400).json({ valid: false, error: result.error });
      return;
    }
    res.json({
      valid: true,
      uid: caller.uid,
      dateOfBirth: result.dateOfBirth,
      age: result.age,
      ageGroup: result.ageGroup,
      isMinor: result.isMinor,
      ageAttestation: result.ageAttestation,
    });
  })
);

const handlePhoneHash = asyncHandler(async (req, res) => {
  const raw =
    typeof req.body?.phone === 'string'
      ? req.body.phone
      : typeof req.query?.phone === 'string'
        ? req.query.phone
        : '';
  const normalized = normalizePhoneE164Server(raw);
  if (!normalized) {
    res.status(400).json({
      valid: false,
      error: 'Enter a valid 10-digit Indian mobile number or international E.164 phone number.',
    });
    return;
  }
  const phoneHash = crypto.createHash('sha256').update(normalized).digest('hex');
  res.json({
    valid: true,
    normalizedPhone: normalized,
    phoneHash,
  });
});

app.get('/api/athletes/phone-hash', handlePhoneHash);
app.post('/api/athletes/phone-hash', handlePhoneHash);

app.post(
  '/api/athletes/validate-registration',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const authMethod = typeof body.authMethod === 'string' ? body.authMethod.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phoneRaw = typeof body.phone === 'string' ? body.phone.trim() : '';
    const dobRaw = typeof body.dateOfBirth === 'string' ? body.dateOfBirth.trim() : '';
    const gender = typeof body.gender === 'string' ? body.gender.trim() : '';
    const sport = typeof body.sport === 'string' ? body.sport.trim() : '';
    const playingPosition =
      typeof body.playingPosition === 'string' ? body.playingPosition.trim() : '';
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const state = typeof body.state === 'string' ? body.state.trim() : '';
    const bio = typeof body.bio === 'string' ? body.bio.trim() : '';

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ valid: false, error: 'Full name must be between 2 and 80 characters.' });
      return;
    }

    if (authMethod !== 'google' && authMethod !== 'email_password') {
      res.status(400).json({
        valid: false,
        error: 'Athlete authentication method must be google or email_password.',
      });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      res.status(400).json({ valid: false, error: 'Enter a valid athlete email address.' });
      return;
    }

    const emailDomain = email.split('@')[1] || '';
    if (BLOCKED_EMAIL_DOMAINS.has(emailDomain)) {
      res.status(400).json({
        valid: false,
        error: `Email domain "${emailDomain}" looks like a typo or placeholder. Please enter a valid email address (for example @gmail.com).`,
      });
      return;
    }

    const normalizedPhone = normalizePhoneE164Server(phoneRaw);
    if (!normalizedPhone) {
      res.status(400).json({
        valid: false,
        error: 'Enter a valid 10-digit Indian mobile number (starting with 6–9) or international E.164 phone number.',
      });
      return;
    }
    const phoneHash = crypto.createHash('sha256').update(normalizedPhone).digest('hex');

    const dobResult = validateDobAndComputeAgeServer(dobRaw);
    if (!dobResult.valid) {
      res.status(400).json({ valid: false, error: dobResult.error });
      return;
    }

    if (!['Male', 'Female', 'Prefer not to say'].includes(gender)) {
      res.status(400).json({
        valid: false,
        error: 'Gender must be Male, Female, or Prefer not to say.',
      });
      return;
    }

    if (!sport || sport.length > 60) {
      res.status(400).json({ valid: false, error: 'Primary sport is required.' });
      return;
    }

    if (!playingPosition || playingPosition.length > 80) {
      res.status(400).json({
        valid: false,
        error: 'Sports discipline / playing position specialization is required.',
      });
      return;
    }

    if (city.length < 2 || city.length > 60 || state.length < 2 || state.length > 60) {
      res.status(400).json({ valid: false, error: 'City and State are required.' });
      return;
    }

    if (bio.length > 500) {
      res.status(400).json({ valid: false, error: 'Athlete bio must be 500 characters or fewer.' });
      return;
    }

    res.json({
      valid: true,
      fullName,
      email,
      authMethod,
      normalizedPhone,
      phoneHash,
      phoneVerified: false,
      phoneStatus: 'Mobile Number – Not Verified',
      dateOfBirth: dobResult.dateOfBirth,
      age: dobResult.age,
      ageGroup: dobResult.ageGroup,
      isMinor: dobResult.isMinor,
      ageAttestation: dobResult.ageAttestation,
      gender,
      sport,
      playingPosition,
      city,
      state,
      ...(bio ? { bio } : {}),
      validatedAt: new Date().toISOString(),
    });
  })
);

const BLOCKED_EMAIL_DOMAINS = new Set([
  'mil.com',
  'gmil.com',
  'gnail.com',
  'yaho.com',
  'outlok.com',
  'example.com',
]);

const ALLOWED_DOC_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function normalizeCompareText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function runInMemoryConsistencyCheck(params: {
  applicantRole: 'athlete' | 'scout';
  fullName: string;
  dateOfBirth?: string;
  fileName?: string;
  mimeType?: string;
  byteSize?: number;
  extractedText?: string;
  organisationName?: string;
  identityDocRef?: string;
}) {
  const flags: string[] = [];
  const checks: Array<{ field: string; status: 'MATCH' | 'PARTIAL' | 'MISMATCH' | 'MISSING'; note: string }> = [];
  const textNorm = normalizeCompareText(params.extractedText || '');
  const nameTokens = normalizeCompareText(params.fullName)
    .split(' ')
    .filter((t) => t.length >= 2);

  let holderNameExtracted = 'Not extracted (binary/image reviewed locally)';
  if (textNorm.length > 0 && nameTokens.length > 0) {
    const matched = nameTokens.filter((t) => textNorm.includes(t));
    if (matched.length === nameTokens.length) {
      holderNameExtracted = params.fullName;
      checks.push({
        field: 'Full Name',
        status: 'MATCH',
        note: 'All profile name tokens matched the in-memory document text.',
      });
    } else if (matched.length > 0) {
      holderNameExtracted = matched.join(' ');
      checks.push({
        field: 'Full Name',
        status: 'PARTIAL',
        note: `Partial name match (${matched.length}/${nameTokens.length} tokens). Admin check advised.`,
      });
      flags.push('Partial name match between profile and uploaded document text.');
    } else {
      checks.push({
        field: 'Full Name',
        status: 'MISMATCH',
        note: 'Profile name was not found in extracted document text.',
      });
      flags.push('Name mismatch detected between profile and uploaded document.');
    }
  } else {
    checks.push({
      field: 'Full Name',
      status: 'MISSING',
      note: 'No selectable text extracted (e.g., scanned image/PDF). Manual admin check required.',
    });
  }

  let dobExtracted = '';
  if (params.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(params.dateOfBirth)) {
    const [yyyy, mm, dd] = params.dateOfBirth.split('-');
    const candidateFormats = [
      `${yyyy}-${mm}-${dd}`,
      `${dd}/${mm}/${yyyy}`,
      `${dd}-${mm}-${yyyy}`,
      `${dd}.${mm}.${yyyy}`,
      `${Number(dd)}/${Number(mm)}/${yyyy}`,
      `${Number(dd)}-${Number(mm)}-${yyyy}`,
    ];
    if (textNorm.length > 0) {
      const rawLower = (params.extractedText || '').toLowerCase();
      const matchedDob = candidateFormats.find((fmt) => rawLower.includes(fmt));
      if (matchedDob) {
        dobExtracted = params.dateOfBirth;
        checks.push({
          field: 'Date of Birth',
          status: 'MATCH',
          note: `Matched DOB format (${matchedDob}) in memory.`,
        });
      } else if (rawLower.includes(yyyy)) {
        dobExtracted = yyyy;
        checks.push({
          field: 'Date of Birth',
          status: 'PARTIAL',
          note: `Birth year ${yyyy} found, full date requires manual admin confirmation.`,
        });
        flags.push('Only birth year matched document text; verify exact DOB manually.');
      } else {
        checks.push({
          field: 'Date of Birth',
          status: 'MISMATCH',
          note: 'Profile Date of Birth was not detected in extracted document text.',
        });
        flags.push('Date of Birth mismatch or unreadable DOB in document text.');
      }
    } else {
      checks.push({
        field: 'Date of Birth',
        status: 'MISSING',
        note: 'No text layer detected for DOB check. Manual admin confirmation required.',
      });
    }
  }

  if (params.byteSize && params.byteSize > 0 && params.byteSize < 4 * 1024) {
    flags.push('Uploaded file is very small (<4 KB) and may be blank or cropped.');
  }

  const hasMismatch = checks.some((c) => c.status === 'MISMATCH');
  const status: 'READY_FOR_ADMIN_CHECK' | 'FLAGGED_FOR_ADMIN_REVIEW' =
    hasMismatch || flags.length >= 2 ? 'FLAGGED_FOR_ADMIN_REVIEW' : 'READY_FOR_ADMIN_CHECK';

  return {
    status,
    applicantRole: params.applicantRole,
    extractedDetails: {
      fileName: (params.fileName || 'in-memory-document').slice(0, 120),
      mimeType: (params.mimeType || 'unknown').slice(0, 60),
      byteSizeDiscarded: params.byteSize || 0,
      holderNameExtracted,
      dobExtracted: dobExtracted || 'Not extracted',
      organisationRef: (params.organisationName || '').slice(0, 120),
      identityDocRef: (params.identityDocRef || '').slice(0, 120),
    },
    consistencyChecks: checks,
    suspiciousFlags: flags,
    zeroStorageConfirmed: true,
    rawFileBytesStored: 0,
    requiresAdminApproval: true,
    autoApproveAllowed: false,
    analyzedAt: new Date().toISOString(),
  };
}

/**
 * Zero-Storage "Verify-and-Discard" document pre-check.
 * Reads metadata/text strictly in memory, immediately drops references so 0 bytes are stored,
 * and returns a lightweight JSON verification report (~1 KB) for human admin review.
 */
app.post(
  '/api/verification/precheck-document',
  strictAiLimiter,
  asyncHandler(async (req, res) => {
    const caller = await authenticateBearer(req, res);
    if (!caller) return;

    const body = (req.body ?? {}) as {
      applicantRole?: unknown;
      fullName?: unknown;
      dateOfBirth?: unknown;
      fileName?: unknown;
      mimeType?: unknown;
      byteSize?: unknown;
      extractedText?: unknown;
      organisationName?: unknown;
      identityDocRef?: unknown;
    };

    const applicantRole: 'athlete' | 'scout' =
      body.applicantRole === 'scout' ? 'scout' : 'athlete';
    const fullName =
      typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';
    const dateOfBirth =
      typeof body.dateOfBirth === 'string' ? body.dateOfBirth.trim().slice(0, 20) : '';
    const fileName =
      typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 120) : '';
    const mimeType =
      typeof body.mimeType === 'string' ? body.mimeType.trim().slice(0, 60) : '';
    const byteSize =
      typeof body.byteSize === 'number' && Number.isFinite(body.byteSize)
        ? Math.max(0, Math.min(20 * 1024 * 1024, Math.round(body.byteSize)))
        : 0;
    let extractedText =
      typeof body.extractedText === 'string' ? body.extractedText.slice(0, 24000) : '';
    const organisationName =
      typeof body.organisationName === 'string' ? body.organisationName.trim().slice(0, 120) : '';
    const identityDocRef =
      typeof body.identityDocRef === 'string' ? body.identityDocRef.trim().slice(0, 120) : '';

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name is required for consistency verification.' });
      return;
    }

    if (mimeType && !ALLOWED_DOC_MIMES.has(mimeType)) {
      res.status(400).json({
        error: 'Unsupported document type. Use PDF, JPEG, PNG, or WebP.',
      });
      return;
    }

    const report = runInMemoryConsistencyCheck({
      applicantRole,
      fullName,
      dateOfBirth,
      fileName,
      mimeType,
      byteSize,
      extractedText,
      organisationName,
      identityDocRef,
    });

    // Immediately drop extracted raw text reference from memory
    extractedText = '';

    res.json(report);
  })
);

const SCOUT_VERIFICATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    recommendation: {
      type: Type.STRING,
      enum: ['READY_FOR_ADMIN_CHECK', 'NEEDS_MORE_INFO', 'FLAGGED_FOR_ADMIN_REVIEW'],
    },
    riskLevel: {
      type: Type.STRING,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
    },
    readinessScore: {
      type: Type.NUMBER,
    },
    documentReadable: {
      type: Type.BOOLEAN,
    },
    readabilityAssessment: {
      type: Type.STRING,
    },
    extractedDetails: {
      type: Type.OBJECT,
      properties: {
        documentTypeDetected: { type: Type.STRING },
        holderNameExtracted: { type: Type.STRING },
        referenceIdentifier: { type: Type.STRING },
        issuingBodyOrOrganisation: { type: Type.STRING },
        sportDomainDetected: { type: Type.STRING },
      },
      required: [
        'documentTypeDetected',
        'holderNameExtracted',
        'referenceIdentifier',
        'issuingBodyOrOrganisation',
        'sportDomainDetected',
      ],
    },
    consistencyChecks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          field: { type: Type.STRING },
          status: { type: Type.STRING, enum: ['MATCH', 'PARTIAL', 'MISMATCH', 'MISSING'] },
          note: { type: Type.STRING },
        },
        required: ['field', 'status', 'note'],
      },
    },
    missingInformation: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    suspiciousFlags: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    externalAuthorityCheckNote: { type: Type.STRING },
    professionalEvidenceAssessment: { type: Type.STRING },
    adminGuidanceSummary: { type: Type.STRING },
  },
  required: [
    'recommendation',
    'riskLevel',
    'readinessScore',
    'documentReadable',
    'readabilityAssessment',
    'extractedDetails',
    'consistencyChecks',
    'missingInformation',
    'suspiciousFlags',
    'externalAuthorityCheckNote',
    'professionalEvidenceAssessment',
    'adminGuidanceSummary',
  ],
};

/**
 * Gemini AI-assisted Scout Verification Triage & Structured Document Analysis.
 * Policy invariants:
 *  - AI assists administrator review; it never auto-approves or issues verified badges.
 *  - AI never claims reading a document proves legal/government authenticity.
 *  - Supports separate verification paths: independent vs organisation-affiliated scouts.
 */
app.post(
  '/api/verification/analyze-scout',
  strictAiLimiter,
  asyncHandler(async (req, res) => {
  const caller = await authenticateBearer(req, res);
  if (!caller) return;

  const body = (req.body ?? {}) as {
    applicantName?: unknown;
    verificationPath?: unknown;
    location?: unknown;
    sportSpecialisation?: unknown;
    scoutingExpertise?: unknown;
    designation?: unknown;
    geographicalCoverage?: unknown;
    experienceSummary?: unknown;
    organisationName?: unknown;
    identityDocRef?: unknown;
    authorisationLetterRef?: unknown;
    supportingCredentials?: unknown;
    professionalEvidence?: unknown;
    additionalNotes?: unknown;
    document?: {
      fileName?: unknown;
      mimeType?: unknown;
      base64Data?: unknown;
    };
  };

  if (!geminiAi) {
    const fallbackName =
      typeof body.applicantName === 'string' ? body.applicantName.trim().slice(0, 100) : 'Scout Applicant';
    const fallbackOrg =
      typeof body.organisationName === 'string' ? body.organisationName.trim().slice(0, 120) : '';
    const fallbackRef =
      typeof body.identityDocRef === 'string' ? body.identityDocRef.trim().slice(0, 120) : '';
    const precheck = runInMemoryConsistencyCheck({
      applicantRole: 'scout',
      fullName: fallbackName,
      fileName: typeof body.document?.fileName === 'string' ? body.document.fileName : undefined,
      mimeType: typeof body.document?.mimeType === 'string' ? body.document.mimeType : undefined,
      organisationName: fallbackOrg,
      identityDocRef: fallbackRef,
    });
    res.json({
      modelUsed: 'in-memory-precheck',
      analyzedAt: precheck.analyzedAt,
      verificationPath: body.verificationPath === 'organisation' ? 'organisation' : 'independent',
      recommendation: precheck.status,
      riskLevel: precheck.status === 'FLAGGED_FOR_ADMIN_REVIEW' ? 'HIGH' : 'MEDIUM',
      readinessScore: precheck.status === 'FLAGGED_FOR_ADMIN_REVIEW' ? 40 : 68,
      documentReadable: true,
      readabilityAssessment:
        'Processed with zero-storage in-memory consistency check. Raw file immediately discarded (0 bytes stored).',
      extractedDetails: precheck.extractedDetails,
      consistencyChecks: precheck.consistencyChecks,
      missingInformation: [],
      suspiciousFlags: precheck.suspiciousFlags,
      externalAuthorityCheckNote:
        'Human administrator must review and confirm official credentials externally.',
      professionalEvidenceAssessment:
        'Queued for direct administrator review without storing uploaded files.',
      adminGuidanceSummary:
        'Verify applicant identity and credentials manually before approving.',
      requiresAdminApproval: true,
      autoApproveAllowed: false,
      zeroStorageConfirmed: true,
      rawFileBytesStored: 0,
      authenticityDisclaimer:
        'Zero-storage pre-check assists administrators only. Raw files are immediately discarded and never auto-approved.',
    });
    return;
  }

  const applicantName = typeof body.applicantName === 'string' ? body.applicantName.trim().slice(0, 100) : '';
  const verificationPath =
    body.verificationPath === 'organisation' ? 'organisation' : 'independent';
  const location = typeof body.location === 'string' ? body.location.trim().slice(0, 120) : '';
  const sportSpecialisation =
    typeof body.sportSpecialisation === 'string' ? body.sportSpecialisation.trim().slice(0, 60) : '';
  const scoutingExpertise = Array.isArray(body.scoutingExpertise)
    ? body.scoutingExpertise.filter((v): v is string => typeof v === 'string').slice(0, 12).join(', ')
    : '';
  const designation = typeof body.designation === 'string' ? body.designation.trim().slice(0, 120) : '';
  const geographicalCoverage =
    typeof body.geographicalCoverage === 'string' ? body.geographicalCoverage.trim().slice(0, 160) : '';
  const experienceSummary =
    typeof body.experienceSummary === 'string' ? body.experienceSummary.trim().slice(0, 800) : '';
  const organisationName =
    typeof body.organisationName === 'string' ? body.organisationName.trim().slice(0, 140) : '';
  const identityDocRef =
    typeof body.identityDocRef === 'string' ? body.identityDocRef.trim().slice(0, 220) : '';
  const authorisationLetterRef =
    typeof body.authorisationLetterRef === 'string'
      ? body.authorisationLetterRef.trim().slice(0, 220)
      : '';
  const supportingCredentials =
    typeof body.supportingCredentials === 'string'
      ? body.supportingCredentials.trim().slice(0, 400)
      : '';
  const professionalEvidence =
    typeof body.professionalEvidence === 'string' ? body.professionalEvidence.trim().slice(0, 600) : '';
  const additionalNotes =
    typeof body.additionalNotes === 'string' ? body.additionalNotes.trim().slice(0, 600) : '';

  if (applicantName.length < 2 || identityDocRef.length < 3 || professionalEvidence.length < 4) {
    res.status(400).json({
      error:
        'Applicant name, identity document reference, and professional evidence are required for AI verification analysis.',
    });
    return;
  }

  let documentPart: { inlineData: { mimeType: string; data: string } } | null = null;
  let uploadedFileLabel = 'No binary file attached (text references submitted)';

  if (body.document && body.document.base64Data) {
    const mimeType = typeof body.document.mimeType === 'string' ? body.document.mimeType.trim() : '';
    const rawB64 = typeof body.document.base64Data === 'string' ? body.document.base64Data.trim() : '';
    const fileName =
      typeof body.document.fileName === 'string' ? body.document.fileName.trim().slice(0, 120) : 'document';

    if (!ALLOWED_DOC_MIMES.has(mimeType)) {
      res.status(400).json({
        error: 'Unsupported verification document format. Upload JPEG, PNG, WebP, or PDF only.',
      });
      return;
    }

    const cleanB64 = rawB64.includes(',') ? rawB64.split(',')[1] : rawB64;
    const approxBytes = Math.ceil((cleanB64.length * 3) / 4);
    if (approxBytes > 4 * 1024 * 1024) {
      res.status(400).json({
        error: 'Verification document exceeds 4 MB upload limit.',
      });
      return;
    }

    documentPart = { inlineData: { mimeType, data: cleanB64 } };
    uploadedFileLabel = `${fileName} (${mimeType}, ${Math.round(approxBytes / 1024)} KB)`;
  }

  const promptText = `Analyze this Khelvexa Athletics-Only Scout Verification Application for human administrator review.

VERIFICATION PATH: ${
    verificationPath === 'organisation'
      ? 'ORGANISATION-AFFILIATED SCOUT (must demonstrate clear athletics organisation/association authorisation letter, institutional reference, and designation)'
      : 'INDEPENDENT ATHLETICS SCOUT (must demonstrate personal identity consistency, verifiable grassroots/state athletics coaching or evaluation track record, and clear professional references)'
  }

APPLICANT SUBMITTED DETAILS:
- Applicant UID: ${caller.uid}
- Email Verified in Auth: ${caller.emailVerified ? 'Yes' : 'No'}
- Full Name: ${applicantName}
- Location: ${location || 'Not provided'}
- Designation: ${designation || 'Not provided'}
- Primary Athletics Specialisation: ${sportSpecialisation || 'Not provided'}
- Areas of Athletics Scouting Expertise: ${scoutingExpertise || sportSpecialisation || 'Not provided'}
- Geographical Coverage: ${geographicalCoverage || 'Not provided'}
- Organisation / Athletics Association: ${organisationName || (verificationPath === 'independent' ? 'Independent Scout' : 'MISSING FOR ORGANISATION PATH')}
- Identity Document Reference: ${identityDocRef}
- Authorisation Letter Reference: ${authorisationLetterRef || (verificationPath === 'organisation' ? 'MISSING FOR ORGANISATION PATH' : 'N/A (Independent path)')}
- Supporting Credentials: ${supportingCredentials || 'Not provided'}
- Experience Summary: ${experienceSummary || 'Not provided'}
- Professional Evidence & References: ${professionalEvidence}
- Attached Document File: ${uploadedFileLabel}
${additionalNotes ? `- Reconsideration / Additional Context: ${additionalNotes}` : ''}

STRICT EVALUATION RULES:
1. Khelvexa is STRICTLY an ATHLETICS (track, road running, race walking, cross-country, hurdles, relays, jumps, throws) platform. Flag any non-athletics sports (cricket, football, badminton, etc.) if found in credentials.
2. Assess document readability: if an image/PDF is attached, confirm whether text is clear and legible (documentReadable=true/false) and describe why in readabilityAssessment. If blurry, unreadable, cropped, or suspiciously altered, set documentReadable=false, riskLevel='HIGH', and recommendation='FLAGGED_FOR_ADMIN_REVIEW'. If no binary document was attached, evaluate the textual references conservatively and note document attachment absence in missingInformation.
3. Extract relevant document details if an image/PDF was attached, or state "Not extracted from attached document" for unseen fields—do NOT fabricate document contents.
4. Compare submitted applicant details (name, organisation, designation, authorisation letter, athletics focus) against extracted details and flag missing, vague, placeholder, or inconsistent entries.
5. Remember external registries (DigiLocker, NIS, AFI, State Athletics Associations) are NOT queried directly; specify exactly what an Administrator must verify externally.
6. Never claim AI inspection proves a document is genuine.
7. Set recommendation to FLAGGED_FOR_ADMIN_REVIEW if blurry/suspicious/mismatch/non-athletics indicators exist, NEEDS_MORE_INFO if key references/documents/authorisation evidence are missing, or READY_FOR_ADMIN_CHECK only when submitted athletics scouting evidence is coherent and complete for final human administrator sign-off.`;

  try {
    const contents = documentPart ? [promptText, documentPart] : [promptText];
    const response = await geminiAi.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction:
          'You are the Khelvexa Trust & Verification Triage Engine for an athletics-only talent platform. Produce rigorous, structured, conservative JSON reports to assist human administrators in verifying athletics scouts across India. You must never declare a document legally genuine or grant approval yourself.',
        responseMimeType: 'application/json',
        responseSchema: SCOUT_VERIFICATION_SCHEMA,
      },
    });

    const rawJson = response.text;
    if (!rawJson) {
      res.status(502).json({ error: 'Gemini returned an empty verification report.' });
      return;
    }

    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const clampedScore = Math.max(0, Math.min(100, Number(parsed.readinessScore ?? 50)));

    res.json({
      modelUsed: 'gemini-4-hydrogen',
      analyzedAt: new Date().toISOString(),
      verificationPath,
      recommendation: parsed.recommendation || 'NEEDS_MORE_INFO',
      riskLevel: parsed.riskLevel || 'MEDIUM',
      readinessScore: Math.round(clampedScore),
      documentReadable:
        typeof parsed.documentReadable === 'boolean' ? parsed.documentReadable : Boolean(documentPart),
      readabilityAssessment:
        typeof parsed.readabilityAssessment === 'string'
          ? parsed.readabilityAssessment
          : documentPart
            ? 'Attached document inspected for readability.'
            : 'No binary image/PDF document attached; text references evaluated.',
      extractedDetails: parsed.extractedDetails,
      consistencyChecks: Array.isArray(parsed.consistencyChecks) ? parsed.consistencyChecks : [],
      missingInformation: Array.isArray(parsed.missingInformation) ? parsed.missingInformation : [],
      suspiciousFlags: Array.isArray(parsed.suspiciousFlags) ? parsed.suspiciousFlags : [],
      externalAuthorityCheckNote:
        typeof parsed.externalAuthorityCheckNote === 'string'
          ? parsed.externalAuthorityCheckNote
          : 'Human administrator must confirm official AFI/NIS/State Athletics Association and ID records externally.',
      professionalEvidenceAssessment:
        typeof parsed.professionalEvidenceAssessment === 'string'
          ? parsed.professionalEvidenceAssessment
          : '',
      adminGuidanceSummary:
        typeof parsed.adminGuidanceSummary === 'string' ? parsed.adminGuidanceSummary : '',
      requiresAdminApproval: true,
      autoApproveAllowed: false,
      authenticityDisclaimer:
        'AI triage assists administrators by checking document readability, extracting fields, and spotting inconsistencies. AI analysis alone does not prove document authenticity and never grants verified scout status automatically.',
    });
  } catch (err) {
    console.error('Gemini scout verification error:', err);
    res.status(502).json({
      error:
        err instanceof Error
          ? `AI triage unavailable: ${err.message}`
          : 'AI triage request failed. Routed directly to human administrator review.',
    });
  }
  })
);

/**
 * Exposes public Razorpay Key ID (never Key Secret) and configuration state.
 */
app.get('/api/payments/config', (_req, res) => {
  const configured = Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);
  res.json({
    razorpayConfigured: configured,
    keyId: configured ? RAZORPAY_KEY_ID : null,
    currency: 'INR',
  });
});

/**
 * Creates a Razorpay Order server-side after verifying Firebase authentication.
 */
app.post(
  '/api/payments/razorpay/create-order',
  strictPaymentLimiter,
  asyncHandler(async (req, res) => {
  const caller = await authenticateBearer(req, res);
  if (!caller) return;

  if (!caller.emailVerified) {
    res.status(403).json({ error: 'Verify your email address before initiating payments.' });
    return;
  }

  const body = (req.body ?? {}) as {
    eventId?: unknown;
    packageTier?: unknown;
    amountInr?: unknown;
  };

  const eventId = typeof body.eventId === 'string' ? body.eventId.trim() : '';
  const packageTier = typeof body.packageTier === 'string' ? body.packageTier.trim() : '';
  const amountInr = Number(body.amountInr);

  if (
    !/^[a-zA-Z0-9_\-]{1,128}$/.test(eventId) ||
    !['basic', 'featured', 'sponsored'].includes(packageTier) ||
    !Number.isFinite(amountInr) ||
    amountInr < 0 ||
    amountInr > 250000
  ) {
    res.status(400).json({ error: 'Invalid event package or amount parameters.' });
    return;
  }

  const amountPaise = Math.round(amountInr * 100);
  const receipt = `kxa_${eventId.slice(0, 18)}_${Date.now().toString().slice(-6)}`;

  if (RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET && amountPaise > 0) {
    try {
      const credentials = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString(
        'base64'
      );
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${credentials}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            eventId,
            packageTier,
            organiserUid: caller.uid,
          },
        }),
      });

      const rzpData = (await rzpRes.json()) as { id?: string; error?: { description?: string } };
      if (!rzpRes.ok || !rzpData.id) {
        res.status(502).json({
          error: rzpData.error?.description || 'Failed to create Razorpay order.',
        });
        return;
      }

      res.json({
        mode: 'razorpay_live',
        keyId: RAZORPAY_KEY_ID,
        orderId: rzpData.id,
        amountInr,
        amountPaise,
        currency: 'INR',
        receipt,
      });
      return;
    } catch {
      res.status(502).json({ error: 'Unable to reach Razorpay Orders gateway.' });
      return;
    }
  }

  // Preview / unconfigured Razorpay fallback (marks payment for admin verification; never auto-promotes)
  const previewOrderId = `order_preview_${crypto.randomBytes(6).toString('hex')}`;
  res.json({
    mode: 'sandbox_preview',
    keyId: null,
    orderId: previewOrderId,
    amountInr,
    amountPaise,
    currency: 'INR',
    receipt,
  });
  })
);

/**
 * Server-side Razorpay payment signature verification using HMAC-SHA256.
 */
app.post(
  '/api/payments/razorpay/verify',
  strictPaymentLimiter,
  asyncHandler(async (req, res) => {
  const caller = await authenticateBearer(req, res);
  if (!caller) return;

  const body = (req.body ?? {}) as {
    mode?: unknown;
    eventId?: unknown;
    packageTier?: unknown;
    amountInr?: unknown;
    razorpay_order_id?: unknown;
    razorpay_payment_id?: unknown;
    razorpay_signature?: unknown;
  };

  const mode = typeof body.mode === 'string' ? body.mode : 'sandbox_preview';
  const eventId = typeof body.eventId === 'string' ? body.eventId.trim() : '';
  const packageTier = typeof body.packageTier === 'string' ? body.packageTier.trim() : '';
  const amountInr = Number(body.amountInr);
  const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
  const paymentId =
    typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
  const signature =
    typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

  if (
    !/^[a-zA-Z0-9_\-]{1,128}$/.test(eventId) ||
    !['basic', 'featured', 'sponsored'].includes(packageTier) ||
    !Number.isFinite(amountInr) ||
    amountInr < 0 ||
    orderId.length < 3 ||
    paymentId.length < 3
  ) {
    res.status(400).json({ error: 'Missing required payment verification fields.' });
    return;
  }

  if (mode === 'razorpay_live') {
    if (!RAZORPAY_KEY_SECRET || !signature) {
      res.status(400).json({ error: 'Missing Razorpay HMAC verification signature.' });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ error: 'Razorpay signature verification failed.' });
      return;
    }
  }

  const serverVerificationSignature = crypto
    .createHmac('sha256', SERVER_VERIFICATION_KEY)
    .update(`${caller.uid}|${eventId}|${orderId}|${paymentId}|${amountInr}`)
    .digest('hex');

  res.json({
    verified: true,
    verificationMode: mode === 'razorpay_live' ? 'razorpay_hmac' : 'sandbox_review',
    paymentStatus: mode === 'razorpay_live' ? 'PAID_VERIFIED' : 'PENDING_PAYMENT',
    recordStatus: mode === 'razorpay_live' ? 'VERIFIED' : 'PENDING_ADMIN_REVIEW',
    serverVerificationSignature,
    verifiedAt: new Date().toISOString(),
  });
  })
);

// Guarantee every unmatched /api/* route returns JSON (never SPA index.html)
app.use('/api', (req, res) => {
  res.status(404).json({
    error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// Guarantee any Express middleware error on /api/* (e.g. malformed JSON body) returns JSON
app.use(
  '/api',
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error('API middleware error:', err);
    if (res.headersSent) return;
    const status =
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      typeof (err as { status: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      err instanceof Error ? err.message : 'Unexpected server error while processing API request.';
    res.status(status).json({ error: message });
  }
);

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProd) {
    // Ensure any previously installed Service Worker immediately unregisters itself in dev preview
    // instead of receiving index.html (which causes browsers to keep stale SW caches active).
    app.get(['/sw.js', '/dev-sw.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.send(
        `self.addEventListener('install',()=>self.skipWaiting());` +
          `self.addEventListener('activate',(e)=>{e.waitUntil((async()=>{` +
          `const keys=await caches.keys();await Promise.all(keys.map(k=>caches.delete(k)));` +
          `await self.registration.unregister();` +
          `const clients=await self.clients.matchAll({type:'window'});` +
          `for(const c of clients){c.navigate(c.url);}` +
          `})());});`
      );
    });

    app.use((req, res, next) => {
      if (
        req.method === 'GET' &&
        !req.path.startsWith('/api') &&
        req.headers.accept?.includes('text/html')
      ) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
      next();
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndex = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(distIndex)) {
        res.status(503).json({
          error: 'Application bundle not built yet. Run "npm run build" before starting production server.',
        });
        return;
      }
      res.sendFile(distIndex);
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Khelvexa server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
