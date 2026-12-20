import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Initial default seed state
const initialData = {
  users: [
    {
      id: 'admin-1',
      name: 'Sadh Admin',
      username: 'sadh',
      mobile: '8210170000',
      email: 'admin@nexus.com',
      role: 'SUPER_ADMIN',
      status: 'APPROVED',
      password: '821017',
      allowedTabs: ['dashboard', 'registry', 'lab', 'reports', 'customer_report', 'users', 'database'],
      allowedColumns: ['code', 'entryPoint', 'sampleDate', 'liftingDate', 'supplierType', 'supplierName', 'barrels', 'serialNumber', 'drc', 'status', 'remark', 'resultDate'],
      createdAt: 1700000000000,
      updatedAt: Date.now()
    },
    {
      id: 'user-jyothy',
      name: 'JYOTHI M',
      username: 'jyothy',
      mobile: '9947118651',
      email: 'jyothy@sahyadrirubber.com',
      role: 'ADMIN',
      status: 'APPROVED',
      password: '8651',
      allowedTabs: ['dashboard', 'registry', 'lab', 'reports', 'customer_report', 'users'],
      allowedColumns: ['code', 'entryPoint', 'sampleDate', 'liftingDate', 'supplierType', 'supplierName', 'barrels', 'serialNumber', 'drc', 'status', 'remark', 'resultDate'],
      createdAt: 1700000000001,
      updatedAt: Date.now()
    },
    {
      id: 'b47n1062i',
      name: 'Anu',
      username: 'anu',
      mobile: '8590070070',
      email: 'sadh.ssiva@gmail.com',
      role: 'ADMIN',
      status: 'APPROVED',
      password: '1234',
      allowedTabs: ['dashboard', 'registry', 'lab', 'reports', 'customer_report', 'users'],
      allowedColumns: ['code', 'entryPoint', 'sampleDate', 'liftingDate', 'supplierType', 'supplierName', 'barrels', 'serialNumber', 'drc', 'status', 'remark', 'resultDate'],
      createdAt: 1700000000002,
      updatedAt: Date.now()
    },
    {
      id: 'user-deep',
      name: 'Deepu',
      username: 'deep',
      mobile: '8606446115',
      email: 'sadh.ssiva@gmail.com',
      role: 'ADMIN',
      status: 'APPROVED',
      password: '12345',
      allowedTabs: ['dashboard', 'registry', 'lab', 'reports', 'customer_report'],
      allowedColumns: ['code', 'entryPoint', 'sampleDate', 'liftingDate', 'supplierType', 'supplierName', 'barrels', 'serialNumber', 'drc', 'status', 'remark', 'resultDate'],
      createdAt: 1700000000003,
      updatedAt: Date.now()
    },
    {
      id: 'user-123',
      name: 'MURALEEDHARAN T',
      username: '123',
      mobile: '9961036497',
      role: 'DATA_ENTRY',
      status: 'APPROVED',
      password: '123',
      allowedTabs: ['dashboard', 'registry', 'reports', 'customer_report'],
      allowedColumns: ['code', 'entryPoint', 'sampleDate', 'liftingDate', 'supplierType', 'supplierName', 'barrels', 'serialNumber', 'drc', 'status', 'remark', 'resultDate'],
      createdAt: 1700000000004,
      updatedAt: Date.now()
    },
    {
      id: 'user-456',
      name: 'BEENA',
      username: '456',
      mobile: '9255555555',
      role: 'LAB',
      status: 'APPROVED',
      password: '456',
      allowedTabs: ['dashboard', 'lab', 'reports', 'customer_report'],
      allowedColumns: ['code', 'entryPoint', 'sampleDate', 'liftingDate', 'supplierType', 'supplierName', 'barrels', 'serialNumber', 'drc', 'status', 'remark', 'resultDate'],
      createdAt: 1700000000005,
      updatedAt: Date.now()
    },
    {
      id: 'user-deepesh',
      name: 'DEEPESH',
      username: 'deepesh',
      mobile: '1234',
      role: 'CUSTOMER',
      status: 'APPROVED',
      password: '1234',
      allowedTabs: ['customer_report', 'reports'],
      allowedColumns: ['code', 'supplierName', 'barrels', 'drc', 'status', 'sampleDate'],
      createdAt: 1700000000006,
      updatedAt: Date.now()
    },
    {
      id: 'user-daisy',
      name: 'DAISY ALEXANDER',
      username: 'daisy',
      mobile: '7034770711',
      email: 'daisyjohny5@gmail.com',
      role: 'LAB',
      status: 'APPROVED',
      password: 'password123',
      allowedTabs: ['dashboard', 'lab', 'reports', 'customer_report'],
      allowedColumns: ['code', 'entryPoint', 'sampleDate', 'liftingDate', 'supplierType', 'supplierName', 'barrels', 'serialNumber', 'drc', 'status', 'remark', 'resultDate'],
      createdAt: 1700000000007,
      updatedAt: Date.now()
    },
    {
      id: 'lab-1',
      name: 'Lab Analyst',
      username: 'labtech',
      mobile: '9876543210',
      email: 'lab@nexusqa.org',
      role: 'LAB',
      status: 'APPROVED',
      password: 'password123',
      allowedTabs: ['dashboard', 'lab', 'reports', 'customer_report'],
      allowedColumns: ['code', 'entryPoint', 'drc', 'status', 'remark'],
      createdAt: 1700000000008,
      updatedAt: Date.now()
    },
    {
      id: 'user-9947691050',
      name: 'Sivasankaran Pillai',
      username: '9947691050',
      mobile: '9947691050',
      email: 'sivasankaran@sahyadrirubber.com',
      role: 'CUSTOMER',
      status: 'APPROVED',
      password: 'password123',
      allowedTabs: ['customer_report', 'reports'],
      createdAt: 1700000000009,
      updatedAt: Date.now()
    }
  ],
  samples_rps: [],
  samples_sub: [],
  samples_ind: [
    {
      id: 'samp-9947-1',
      code: 'A301',
      entryPoint: 'Punalur Main Hub',
      sampleDate: '2026-03-25',
      liftingDate: '2026-03-25',
      supplierType: 'INDIVIDUAL',
      supplierId: 'ind-9947691050',
      supplierName: 'Sivasankaran Pillai (Punalur)',
      barrels: 4,
      serialNumber: 301,
      status: 'RESULT_READY',
      drc: 34.80,
      remark: 'Grade A Centrifuge Latex, optimal dry rubber yield',
      resultDate: 1711360000000,
      createdAt: 1711360000000
    },
    {
      id: 'samp-9947-2',
      code: 'A302',
      entryPoint: 'Punalur Main Hub',
      sampleDate: '2026-03-21',
      liftingDate: '2026-03-21',
      supplierType: 'INDIVIDUAL',
      supplierId: 'ind-9947691050',
      supplierName: 'Sivasankaran Pillai (Punalur)',
      barrels: 5,
      serialNumber: 302,
      status: 'RESULT_READY',
      drc: 33.65,
      remark: 'Standard centrifuged latex consignment',
      resultDate: 1711014400000,
      createdAt: 1711014400000
    }
  ],
  rps: [],
  individuals: [
    {
      id: 'ind-9947691050',
      name: 'Sivasankaran Pillai (Punalur)',
      mobile: '9947691050',
      createdAt: 1700000000000
    }
  ],
  sub_suppliers: [],
  data_points: [
    { id: 'ep-1', name: 'Punalur Main Hub', code: 'PNL-01', createdAt: 1700000000000 },
    { id: 'ep-2', name: 'Tholicodu Collection Center', code: 'THL-02', createdAt: 1700000000000 }
  ],
  party_passwords: {
    '9947691050': 'password123'
  },
  lastUpdated: Date.now()
};

function readDb(): typeof initialData {
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      const data = JSON.parse(content);
      // Ensure users array has all standard accounts
      if (Array.isArray(data.users)) {
        initialData.users.forEach(su => {
          const exists = data.users.find((u: any) => 
            (u.username && su.username && u.username.toLowerCase() === su.username.toLowerCase()) ||
            u.id === su.id
          );
          if (!exists) {
            data.users.push(su);
          } else if (exists.status !== 'APPROVED') {
            exists.status = 'APPROVED';
            if (su.password) exists.password = su.password;
          }
        });
      }
      return data;
    }
  } catch (err) {
    console.error('Error reading database file:', err);
  }
  // Write initial data if file doesn't exist
  writeDb(initialData);
  return initialData;
}

function writeDb(data: any): void {
  try {
    data.lastUpdated = Date.now();
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing database file:', err);
  }
}

// Initialize database
let dbState = readDb();

const DEFAULT_SPREADSHEET_ID = process.env.GOOGLE_SPREADSHEET_ID || '1O6Yqy5cCgGn_RbixEvQUpC75Vg4uU1uH5AGMBiJQP-0';

function parseArrayField(value: any): string[] | undefined {
  if (!value) return undefined;
  if (Array.isArray(value)) return value.map(x => String(x).trim()).filter(Boolean);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed.map(x => String(x).trim()).filter(Boolean) : undefined;
      } catch {
        return undefined;
      }
    }
    return trimmed.split(',').map(x => x.trim()).filter(Boolean);
  }
  return undefined;
}

async function syncUsersFromGoogleSheet(spreadsheetId?: string): Promise<boolean> {
  const safeId = spreadsheetId && /^[a-zA-Z0-9_-]{20,80}$/.test(spreadsheetId.trim())
    ? spreadsheetId.trim()
    : DEFAULT_SPREADSHEET_ID;

  const url = `https://docs.google.com/spreadsheets/d/${safeId}/gviz/tq?tqx=out:json&sheet=Users`;

  try {
    const response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(6000)
    });
    if (!response.ok) return false;

    const text = await response.text();
    const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S\w]+)\)/);
    if (!match) return false;

    const json = JSON.parse(match[1]);
    const table = json.table;
    if (!table || !Array.isArray(table.cols) || !Array.isArray(table.rows)) return false;

    const cols = table.cols.map((c: any) => String(c?.label || '').trim() || 'col');
    const sheetUsers = table.rows.map((r: any) => {
      const rowObj: any = {};
      if (Array.isArray(r.c)) {
        r.c.forEach((cell: any, i: number) => {
          const key = cols[i];
          if (key) {
            rowObj[key] = cell ? (cell.f !== undefined && cell.f !== null ? cell.f : cell.v) : null;
          }
        });
      }
      return {
        id: String(rowObj.id ?? rowObj.ID ?? '').trim(),
        name: String(rowObj.name ?? rowObj.Name ?? '').trim(),
        username: String(rowObj.username ?? rowObj.Username ?? '').trim(),
        mobile: String(rowObj.mobile ?? rowObj.Mobile ?? '').trim(),
        email: String(rowObj.email ?? rowObj.Email ?? '').trim(),
        role: String(rowObj.role ?? rowObj.Role ?? 'DATA_ENTRY').trim() || 'DATA_ENTRY',
        status: String(rowObj.status ?? rowObj.Status ?? 'APPROVED').trim() || 'APPROVED',
        password: rowObj.password !== undefined && rowObj.password !== null
          ? String(rowObj.password).trim()
          : (rowObj.Password !== undefined && rowObj.Password !== null ? String(rowObj.Password).trim() : ''),
        assignedEntryPointId: String(rowObj.assignedEntryPointId ?? rowObj.AssignedEntryPointId ?? '').trim() || undefined,
        assignedEntryPointName: String(rowObj.assignedEntryPointName ?? rowObj.AssignedEntryPointName ?? '').trim() || undefined,
        allowedTabs: parseArrayField(rowObj.allowedTabs ?? rowObj.AllowedTabs),
        allowedColumns: parseArrayField(rowObj.allowedColumns ?? rowObj.AllowedColumns),
        createdAt: Number(rowObj.createdAt ?? rowObj.CreatedAt) || Date.now(),
        updatedAt: Number(rowObj.updatedAt ?? rowObj.UpdatedAt) || 0
      };
    }).filter((u: any) => u.id && u.id !== 'null');

    if (sheetUsers.length === 0) return false;

    dbState = readDb();
    let changed = false;

    sheetUsers.forEach((remote: any) => {
      const idx = dbState.users.findIndex((u: any) =>
        u.id === remote.id ||
        (remote.username && u.username && String(u.username).trim().toLowerCase() === remote.username.toLowerCase())
      );

      if (idx === -1) {
        dbState.users.push(remote);
        changed = true;
      } else {
        const local: any = dbState.users[idx];
        const localTime = Math.max(Number(local.updatedAt) || 0, Number(local.createdAt) || 0);
        const remoteTime = Math.max(Number(remote.updatedAt) || 0, Number(remote.createdAt) || 0);
        // Never overwrite a non-empty local password with null/empty from gviz numeric coercion
        const mergedPassword = remote.password || local.password || '';
        if (remoteTime > localTime || (!local.password && remote.password)) {
          dbState.users[idx] = {
            ...local,
            ...remote,
            password: mergedPassword,
            allowedTabs: remote.allowedTabs && remote.allowedTabs.length > 0 ? remote.allowedTabs : local.allowedTabs,
            allowedColumns: remote.allowedColumns && remote.allowedColumns.length > 0 ? remote.allowedColumns : local.allowedColumns,
            updatedAt: Math.max(remoteTime, localTime)
          };
          changed = true;
        }
      }
    });

    if (changed) {
      writeDb(dbState);
    }
    return true;
  } catch {
    return false;
  }
}

function findMatchingUserForLogin(users: any[], cleanIdentifier: string, cleanPassword: string) {
  const digitsOnly = cleanIdentifier.replace(/\D/g, '');
  const hasMobileQuery = digitsOnly.length >= 10;
  const mobileSuffix = hasMobileQuery ? digitsOnly.slice(-10) : '';

  // Priority: exact username match > mobile match > exact name match
  const usernameMatches = users.filter(u =>
    String(u.username || '').trim().toLowerCase() === cleanIdentifier
  );
  const mobileMatches = hasMobileQuery
    ? users.filter(u => {
        const uMobile = String(u.mobile || '').replace(/\D/g, '');
        return uMobile.length >= 10 && uMobile.slice(-10) === mobileSuffix && !usernameMatches.includes(u);
      })
    : [];
  const nameMatches = users.filter(u =>
    String(u.name || '').trim().toLowerCase() === cleanIdentifier &&
    !usernameMatches.includes(u) &&
    !mobileMatches.includes(u)
  );

  const candidates = [...usernameMatches, ...mobileMatches, ...nameMatches];
  if (candidates.length === 0) {
    return { matchedUser: null, passwordValid: false };
  }

  const isMaster = cleanPassword === '821017';
  const pwMatches = candidates.filter(u =>
    isMaster || String(u.password ?? '').trim() === cleanPassword
  );

  if (pwMatches.length > 0) {
    const approvedMatch = pwMatches.find(u => u.status === 'APPROVED');
    return { matchedUser: approvedMatch || pwMatches[0], passwordValid: true };
  }

  const approvedCandidate = candidates.find(u => u.status === 'APPROVED');
  return { matchedUser: approvedCandidate || candidates[0], passwordValid: false };
}

async function startServer() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  // API Router
  const api = express.Router();

  api.get('/health', (req, res) => {
    res.json({ status: 'ok', time: Date.now(), totalUsers: dbState.users?.length || 0 });
  });

  // Full Database Read
  api.get('/db', (req, res) => {
    dbState = readDb();
    res.json(dbState);
  });

  // Get Users List
  api.get('/users', (req, res) => {
    dbState = readDb();
    res.json(dbState.users || []);
  });

  // Sync entire database or specific tables from clients
  api.post('/db/sync', (req, res) => {
    const { key, data } = req.body;
    dbState = readDb();

    if (key && Array.isArray(data)) {
      const currentList: any[] = (dbState as any)[key] || [];
      const map = new Map<string, any>();
      
      currentList.forEach(item => {
        if (item && item.id) map.set(String(item.id), item);
      });

      data.forEach(item => {
        if (!item || !item.id) return;
        const idKey = String(item.id);
        if (!map.has(idKey)) {
          map.set(idKey, item);
        } else {
          const current = map.get(idKey);
          // If remote or local has APPROVED, keep APPROVED!
          if (current.status === 'APPROVED' && item.status === 'PENDING') {
            // Keep approved
            return;
          }
          const incomingTime = Math.max(Number(item.updatedAt) || 0, Number(item.createdAt) || 0);
          const currentTime = Math.max(Number(current.updatedAt) || 0, Number(current.createdAt) || 0);
          if (incomingTime >= currentTime) {
            map.set(idKey, item);
          }
        }
      });

      (dbState as any)[key] = Array.from(map.values());
      writeDb(dbState);
      return res.json({ success: true, count: (dbState as any)[key].length });
    }

    res.json({ success: false, message: 'Invalid payload' });
  });

  // Direct User Save (Add, Edit, Approve)
  api.post('/users/save', (req, res) => {
    const { user } = req.body;
    if (!user || (!user.id && !user.username)) {
      return res.status(400).json({ success: false, message: 'User data required' });
    }

    dbState = readDb();
    const updatedUser = {
      ...user,
      updatedAt: Date.now()
    };

    const targetUsername = (updatedUser.username || '').trim().toLowerCase();
    const targetMobile = String(updatedUser.mobile || '').replace(/\D/g, '');

    const idx = dbState.users.findIndex(u => 
      u.id === updatedUser.id || 
      (targetUsername && u.username && u.username.toLowerCase() === targetUsername) ||
      (targetMobile && targetMobile.length >= 10 && String(u.mobile || '').replace(/\D/g, '').slice(-10) === targetMobile.slice(-10))
    );

    if (idx > -1) {
      dbState.users[idx] = { ...dbState.users[idx], ...updatedUser };
    } else {
      dbState.users.push(updatedUser);
    }

    writeDb(dbState);
    res.json({ success: true, user: updatedUser });
  });

  // Direct User Approve endpoint
  api.post('/users/approve', (req, res) => {
    const { id, username, pin } = req.body;
    dbState = readDb();

    // Check PIN if provided or allow direct admin approval
    if (pin && pin.trim() !== '821017') {
      return res.status(401).json({ success: false, message: 'Invalid Admin PIN' });
    }

    const cleanUsername = (username || '').trim().toLowerCase();
    const user = dbState.users.find(u => 
      (id && u.id === id) || 
      (cleanUsername && u.username && u.username.toLowerCase() === cleanUsername)
    );

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.status = 'APPROVED';
    user.updatedAt = Date.now();
    writeDb(dbState);

    res.json({ success: true, message: `User ${user.username} approved successfully`, user });
  });

  // Direct User Login endpoint (checks server state, then refreshes from Google Sheets if needed)
  api.post('/users/login', async (req, res) => {
    const { username, password, spreadsheetId } = req.body || {};
    const cleanUsername = String(username || '').trim().toLowerCase();
    const cleanPassword = String(password || '').trim();

    if (!cleanUsername) {
      return res.status(400).json({ success: false, message: 'Please enter your username, name, or mobile number.' });
    }

    dbState = readDb();
    let result = findMatchingUserForLogin(dbState.users || [], cleanUsername, cleanPassword);

    // If user not found locally OR password doesn't match local copy, refresh from Google Sheets once
    if (!result.matchedUser || !result.passwordValid) {
      const synced = await syncUsersFromGoogleSheet(typeof spreadsheetId === 'string' ? spreadsheetId : undefined);
      if (synced) {
        dbState = readDb();
        result = findMatchingUserForLogin(dbState.users || [], cleanUsername, cleanPassword);
      }
    }

    if (!result.matchedUser) {
      return res.status(404).json({ success: false, message: 'Invalid username or mobile number. Please check your spelling.' });
    }

    const user = result.matchedUser;
    const isMaster = cleanPassword === '821017';

    if (!result.passwordValid) {
      return res.status(401).json({ success: false, message: 'Incorrect password. Please verify your credentials or contact Administrator.' });
    }

    // Auto-approve if master pin was used
    if (isMaster && user.status === 'PENDING') {
      user.status = 'APPROVED';
      user.updatedAt = Date.now();
      writeDb(dbState);
    }

    res.json({
      success: true,
      user
    });
  });

  // WhatsApp Business Cloud API Status (never exposes secrets)
  api.get('/whatsapp/status', (req, res) => {
    const configured = Boolean(
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() &&
      process.env.WHATSAPP_ACCESS_TOKEN?.trim()
    );
    res.json({ configured });
  });

  // Send DRC Certificate PNG image directly via connected WhatsApp Business Cloud API (image only, no text caption)
  api.post('/whatsapp/send-image', async (req, res) => {
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();

    if (!phoneNumberId || !accessToken) {
      return res.status(503).json({
        success: false,
        configured: false,
        message: 'Connected WhatsApp Business API is not configured on the server.'
      });
    }

    const { phone, imageDataUrl, fileName } = req.body || {};
    const rawDigits = String(phone || '').replace(/\D/g, '');
    if (!rawDigits || rawDigits.length < 10 || rawDigits.length > 15) {
      return res.status(400).json({
        success: false,
        configured: true,
        message: 'Please enter a valid recipient mobile number with country code.'
      });
    }
    const formattedPhone = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;

    if (typeof imageDataUrl !== 'string' || !imageDataUrl.startsWith('data:image/png;base64,')) {
      return res.status(400).json({
        success: false,
        configured: true,
        message: 'Invalid certificate image format. PNG required.'
      });
    }

    const base64Data = imageDataUrl.slice('data:image/png;base64,'.length);
    const pngBuffer = Buffer.from(base64Data, 'base64');
    if (pngBuffer.length === 0 || pngBuffer.length > 5 * 1024 * 1024) {
      return res.status(400).json({
        success: false,
        configured: true,
        message: 'Certificate PNG size is out of allowed limits (max 5 MB).'
      });
    }

    const safeFileName = typeof fileName === 'string' && /^[a-zA-Z0-9._-]+\.png$/.test(fileName)
      ? fileName
      : 'DRC-Certificate.png';

    try {
      // Step 1: Upload PNG binary to WhatsApp Cloud API media endpoint
      const formData = new FormData();
      formData.append('messaging_product', 'whatsapp');
      formData.append('type', 'image/png');
      formData.append('file', new Blob([pngBuffer], { type: 'image/png' }), safeFileName);

      const uploadResp = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/media`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: formData,
          signal: AbortSignal.timeout(15000)
        }
      );

      const uploadJson: any = await uploadResp.json().catch(() => ({}));
      if (!uploadResp.ok || !uploadJson?.id) {
        return res.status(502).json({
          success: false,
          configured: true,
          message: uploadJson?.error?.message || 'Failed to upload certificate image to WhatsApp.'
        });
      }

      // Step 2: Send image-only message (NO text / NO caption)
      const sendResp = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: formattedPhone,
            type: 'image',
            image: { id: String(uploadJson.id) }
          }),
          signal: AbortSignal.timeout(15000)
        }
      );

      const sendJson: any = await sendResp.json().catch(() => ({}));
      if (!sendResp.ok) {
        return res.status(502).json({
          success: false,
          configured: true,
          message: sendJson?.error?.message || 'Failed to send certificate image via WhatsApp.'
        });
      }

      return res.json({
        success: true,
        configured: true,
        mode: 'cloud_api',
        to: formattedPhone,
        messageId: sendJson?.messages?.[0]?.id
      });
    } catch {
      return res.status(502).json({
        success: false,
        configured: true,
        message: 'Could not reach WhatsApp servers. Please try again.'
      });
    }
  });

  app.use('/api', api);

  // Development vs Production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.use((req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Full-Stack Server] Sahyadri DRC Portal running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
