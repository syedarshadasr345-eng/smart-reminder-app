import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Ensure data folder exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Initial Seed Database
const getInitialDatabase = () => ({
  users: [
    {
      id: 'usr_syed_arshad',
      name: 'Syed Arshad',
      email: 'syed@example.com',
      password: 'password123',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      role: 'pro_member',
      created_at: '2026-01-15T08:00:00.000Z',
    },
    {
      id: 'usr_sarah_chen',
      name: 'Sarah Chen',
      email: 'sarah@tech.co',
      password: 'password123',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
      role: 'member',
      created_at: '2026-02-01T10:30:00.000Z',
    },
  ],
  places: [
    {
      id: 'place-home',
      user_id: 'usr_syed_arshad',
      name: 'Home Sanctuary',
      type: 'home',
      address: '221B Baker St, West End',
      latitude: 37.7749,
      longitude: -122.4194,
      radius_meters: 100,
      icon: 'home',
    },
    {
      id: 'place-office',
      user_id: 'usr_syed_arshad',
      name: 'Salesforce Tech Tower',
      type: 'office',
      address: 'Salesforce Tower, Downtown',
      latitude: 37.7897,
      longitude: -122.3972,
      radius_meters: 150,
      icon: 'briefcase',
    },
    {
      id: 'place-gym',
      user_id: 'usr_syed_arshad',
      name: 'Metro Fitness Club',
      type: 'gym',
      address: '450 Fitness Blvd',
      latitude: 37.7651,
      longitude: -122.421,
      radius_meters: 100,
      icon: 'dumbbell',
    },
    {
      id: 'place-market',
      user_id: 'usr_syed_arshad',
      name: 'Whole Foods Market',
      type: 'market',
      address: '399 4th St',
      latitude: 37.782,
      longitude: -122.401,
      radius_meters: 120,
      icon: 'shopping-cart',
    },
    // Sarah's places
    {
      id: 'place-sarah-home',
      user_id: 'usr_sarah_chen',
      name: 'Mission Loft',
      type: 'home',
      address: 'Valencia & 18th St',
      latitude: 37.7615,
      longitude: -122.4215,
      radius_meters: 90,
      icon: 'home',
    },
    {
      id: 'place-sarah-studio',
      user_id: 'usr_sarah_chen',
      name: 'Design Innovation Lab',
      type: 'office',
      address: 'Potrero Design Center',
      latitude: 37.766,
      longitude: -122.403,
      radius_meters: 130,
      icon: 'briefcase',
    },
  ],
  reminders: [
    {
      id: 'rem-syed-1',
      user_id: 'usr_syed_arshad',
      raw_text: "don't forget my badge tomorrow when leaving home",
      parsed_action: 'Take office security badge & lanyard',
      category: 'item',
      trigger_type: 'location',
      trigger_config: {
        place_id: 'place-home',
        place_name: 'Home Sanctuary',
        geofence_event: 'exit',
        time_label: 'When leaving Home',
      },
      priority: 'urgent',
      status: 'pending',
      source: 'user_manual',
      created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
    {
      id: 'rem-syed-2',
      user_id: 'usr_syed_arshad',
      raw_text: 'review project slide deck before 2pm sync',
      parsed_action: 'Review Q3 roadmap slide deck',
      category: 'task',
      trigger_type: 'time',
      trigger_config: {
        scheduled_at: new Date(Date.now() + 3600000 * 3).toISOString(),
        time_label: 'Today, 2:00 PM',
      },
      priority: 'normal',
      status: 'pending',
      source: 'user_manual',
      created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 4).toISOString(),
    },
    {
      id: 'rem-syed-3',
      user_id: 'usr_syed_arshad',
      raw_text: 'grab milk and organic eggs from market',
      parsed_action: 'Buy fresh milk and pasture-raised eggs',
      category: 'errand',
      trigger_type: 'location',
      trigger_config: {
        place_id: 'place-market',
        place_name: 'Whole Foods Market',
        geofence_event: 'enter',
        time_label: 'When near Market',
      },
      priority: 'low',
      status: 'pending',
      source: 'user_manual',
      created_at: new Date(Date.now() - 86400000).toISOString(),
      updated_at: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'rem-syed-4',
      user_id: 'usr_syed_arshad',
      raw_text: 'bring gym shoes monday morning',
      parsed_action: 'Pack gym bag (shorts, shoes, bottle)',
      category: 'habit',
      trigger_type: 'time',
      trigger_config: {
        time_label: 'Mon 7:30 AM',
      },
      priority: 'normal',
      status: 'completed',
      source: 'user_manual',
      created_at: new Date(Date.now() - 86400000 * 7).toISOString(),
      updated_at: new Date(Date.now() - 86400000 * 7).toISOString(),
      completed_at: new Date(Date.now() - 86400000 * 7 + 3600000).toISOString(),
    },
    // Sarah's reminders
    {
      id: 'rem-sarah-1',
      user_id: 'usr_sarah_chen',
      raw_text: 'pick up dry cleaning on the way back from studio',
      parsed_action: 'Pick up blazer & dry clean coats',
      category: 'errand',
      trigger_type: 'location',
      trigger_config: {
        place_id: 'place-sarah-studio',
        place_name: 'Design Innovation Lab',
        geofence_event: 'exit',
        time_label: 'When leaving Studio',
      },
      priority: 'urgent',
      status: 'pending',
      source: 'user_manual',
      created_at: new Date(Date.now() - 3600000).toISOString(),
      updated_at: new Date(Date.now() - 3600000).toISOString(),
    },
    {
      id: 'rem-sarah-2',
      user_id: 'usr_sarah_chen',
      raw_text: 'water office succulents Friday 4pm',
      parsed_action: 'Water indoor desk succulents & mist ferns',
      category: 'task',
      trigger_type: 'time',
      trigger_config: {
        time_label: 'Friday, 4:00 PM',
      },
      priority: 'normal',
      status: 'pending',
      source: 'user_manual',
      created_at: new Date(Date.now() - 7200000).toISOString(),
      updated_at: new Date(Date.now() - 7200000).toISOString(),
    },
  ],
  patterns: [
    {
      id: 'pat-syed-1',
      user_id: 'usr_syed_arshad',
      pattern_title: 'Monday Morning Gym Gear',
      description: 'You frequently pack gym gear on Monday mornings before 8:00 AM.',
      proposed_action: 'Pack gym bag (clothes, trainers & protein shaker)',
      category: 'habit',
      trigger_type: 'time',
      trigger_config: {
        scheduled_at: '2026-09-08T07:30:00.000Z',
        time_label: 'Monday, 7:30 AM',
        recurrence_rule: 'FREQ=WEEKLY;BYDAY=MO',
      },
      confidence: 0.92,
      times_suggested: 4,
      times_accepted: 3,
      times_dismissed: 0,
      based_on_items: ['rem-syed-4'],
      last_evaluated_at: new Date().toISOString(),
      status: 'active',
    },
    {
      id: 'pat-syed-2',
      user_id: 'usr_syed_arshad',
      pattern_title: 'Office Departure Charger Check',
      description: 'You often forget your laptop charger when departing the office around 6:00 PM.',
      proposed_action: 'Unplug and grab laptop charger & earbuds',
      category: 'item',
      trigger_type: 'location',
      trigger_config: {
        place_id: 'place-office',
        place_name: 'Salesforce Tech Tower',
        geofence_event: 'exit',
        time_label: 'When leaving Office',
      },
      confidence: 0.81,
      times_suggested: 2,
      times_accepted: 2,
      times_dismissed: 0,
      based_on_items: [],
      last_evaluated_at: new Date().toISOString(),
      status: 'active',
    },
    {
      id: 'pat-sarah-1',
      user_id: 'usr_sarah_chen',
      pattern_title: 'Studio Departure Tablet Pencil Check',
      description: 'You often leave the Apple Pencil charging at your desk on Fridays.',
      proposed_action: 'Pack Apple Pencil & drawing stylus',
      category: 'item',
      trigger_type: 'location',
      trigger_config: {
        place_id: 'place-sarah-studio',
        place_name: 'Design Innovation Lab',
        geofence_event: 'exit',
        time_label: 'When leaving Studio',
      },
      confidence: 0.85,
      times_suggested: 2,
      times_accepted: 1,
      times_dismissed: 0,
      based_on_items: [],
      last_evaluated_at: new Date().toISOString(),
      status: 'active',
    },
  ],
  settings: {
    usr_syed_arshad: {
      quiet_hours_enabled: true,
      quiet_hours_start: '22:00',
      quiet_hours_end: '07:30',
      morning_brief_time: '08:00',
      sound_enabled: true,
      haptic_enabled: true,
      ai_provider: 'local_smart_parser',
    },
    usr_sarah_chen: {
      quiet_hours_enabled: true,
      quiet_hours_start: '23:00',
      quiet_hours_end: '08:00',
      morning_brief_time: '08:30',
      sound_enabled: true,
      haptic_enabled: true,
      ai_provider: 'local_smart_parser',
    },
  },
});

// Database helper functions
const readDb = () => {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const initial = getInitialDatabase();
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
      return initial;
    }
    const data = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading db.json, returning fallback seed:', err);
    return getInitialDatabase();
  }
};

const writeDb = (data) => {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Error writing to db.json:', err);
    return false;
  }
};

// Initialize DB on boot
readDb();

// Resolve user ID safely from Bearer token (supports salted and legacy unsalted tokens)
const resolveUserIdFromToken = (token, users) => {
  if (!token) return null;
  if (!token.startsWith('smt_token_')) {
    return token;
  }

  const withoutPrefix = token.slice('smt_token_'.length);
  if (users.some((u) => u.id === withoutPrefix)) {
    return withoutPrefix;
  }

  const lastUnderscore = withoutPrefix.lastIndexOf('_');
  if (lastUnderscore > 0) {
    const candidate = withoutPrefix.slice(0, lastUnderscore);
    if (users.some((u) => u.id === candidate)) {
      return candidate;
    }
    return candidate.startsWith('usr_') ? candidate : `usr_${candidate}`;
  }

  return withoutPrefix.startsWith('usr_') ? withoutPrefix : `usr_${withoutPrefix}`;
};

// Auth Middleware: Extracts user from Authorization header or X-User-Id header
const authenticate = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const directUserId = req.headers['x-user-id'];
    const db = readDb();

    let userId = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7).trim();
      userId = resolveUserIdFromToken(token, db.users);
    } else if (directUserId) {
      userId = String(directUserId).trim();
    }

    if (!userId) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    let user = db.users.find((u) => u.id === userId);
    // Fallback to X-User-Id if Bearer token came from an older offline session
    if (!user && directUserId) {
      user = db.users.find((u) => u.id === String(directUserId).trim());
    }

    if (!user) {
      return res.status(401).json({ error: 'User not found. Session expired.' });
    }

    req.user = user;
    next();
  } catch (err) {
    console.error('Authentication error:', err);
    return res.status(500).json({ error: 'Authentication check failed.' });
  }
};

// Generate auth token
const generateToken = (userId) => {
  const salt = Math.random().toString(36).substring(2, 10);
  return `smt_token_${userId}_${salt}`;
};

// ==========================================
// API ROUTES
// ==========================================

// Health Check & Diagnostics
app.get('/api/health', (req, res) => {
  const db = readDb();
  res.json({
    status: 'ok',
    service: 'Smart Reminder API Backend',
    version: '2.4.0',
    timestamp: new Date().toISOString(),
    stats: {
      total_users: db.users.length,
      total_reminders: db.reminders.length,
      total_places: db.places.length,
      total_patterns: db.patterns.length,
    },
  });
});

// Demo accounts for quick 1-click testing
app.get('/api/auth/demo-users', (req, res) => {
  const db = readDb();
  const demos = db.users.map(({ password: _password, ...user }) => user);
  res.json({ users: demos });
});

// Register New User
app.post('/api/auth/register', (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required.' });
  }

  const db = readDb();
  const existing = db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  // Create clean user ID from name
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .slice(0, 16);
  const randomSuffix = Math.random().toString(36).substring(2, 6);
  const newUserId = `usr_${slug}_${randomSuffix}`;

  const newUser = {
    id: newUserId,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password,
    avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name)}`,
    role: 'member',
    created_at: new Date().toISOString(),
  };

  db.users.push(newUser);

  // Initialize starter settings for new user
  if (!db.settings) db.settings = {};
  db.settings[newUserId] = {
    quiet_hours_enabled: true,
    quiet_hours_start: '22:00',
    quiet_hours_end: '07:30',
    morning_brief_time: '08:00',
    sound_enabled: true,
    haptic_enabled: true,
    ai_provider: 'local_smart_parser',
  };

  // Add default Home place for this new user
  db.places.push({
    id: `place-home-${newUserId}`,
    user_id: newUserId,
    name: 'Home',
    type: 'home',
    address: 'My Residence',
    latitude: 37.7749,
    longitude: -122.4194,
    radius_meters: 100,
    icon: 'home',
  });

  // Welcome reminder
  db.reminders.push({
    id: `rem-welcome-${Date.now()}`,
    user_id: newUserId,
    raw_text: `Welcome to Smart Reminder, ${name}! Log your first task.`,
    parsed_action: `Welcome to Smart Reminder! Try typing "pack keys tomorrow when leaving home"`,
    category: 'task',
    trigger_type: 'time',
    trigger_config: {
      time_label: 'Today, Welcome',
    },
    priority: 'normal',
    status: 'pending',
    source: 'ai_suggested',
    suggested_reason: 'Welcome onboarding guide',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  writeDb(db);

  const token = generateToken(newUser.id);
  const { password: _, ...userWithoutPassword } = newUser;

  res.status(201).json({
    message: 'User created successfully',
    user: userWithoutPassword,
    token,
  });
});

// Login
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const db = readDb();
  const user = db.users.find(
    (u) => u.email.toLowerCase() === email.toLowerCase() && u.password === password
  );

  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = generateToken(user.id);
  const { password: _, ...userWithoutPassword } = user;

  res.json({
    message: 'Login successful',
    user: userWithoutPassword,
    token,
  });
});

// Get Current User Profile
app.get('/api/auth/me', authenticate, (req, res) => {
  const { password: _, ...userWithoutPassword } = req.user;
  res.json({ user: userWithoutPassword });
});

// ==========================================
// REMINDERS ENDPOINTS (User Partitioned)
// ==========================================

// Get all reminders for current user
app.get('/api/reminders', authenticate, (req, res) => {
  const db = readDb();
  const userReminders = db.reminders.filter((r) => r.user_id === req.user.id);
  res.json({ reminders: userReminders });
});

// Create reminder
app.post('/api/reminders', authenticate, (req, res) => {
  const { raw_text, parsed_action, category, trigger_type, trigger_config, priority, source, suggested_reason } = req.body;

  if (!raw_text && !parsed_action) {
    return res.status(400).json({ error: 'Reminder content is required.' });
  }

  const db = readDb();
  const newReminder = {
    id: req.body.id || `rem-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    user_id: req.user.id,
    raw_text: raw_text || parsed_action,
    parsed_action: parsed_action || raw_text,
    category: category || 'task',
    trigger_type: trigger_type || 'time',
    trigger_config: trigger_config || {},
    priority: priority || 'normal',
    status: 'pending',
    source: source || 'user_manual',
    suggested_reason: suggested_reason || undefined,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  db.reminders.unshift(newReminder);
  writeDb(db);

  res.status(201).json({ reminder: newReminder });
});

// Update reminder
app.put('/api/reminders/:id', authenticate, (req, res) => {
  const { id } = req.params;
  const db = readDb();

  const index = db.reminders.findIndex((r) => r.id === id && r.user_id === req.user.id);
  if (index === -1) {
    return res.status(404).json({ error: 'Reminder not found or unauthorized.' });
  }

  const existing = db.reminders[index];
  const updated = {
    ...existing,
    ...req.body,
    id: existing.id,
    user_id: req.user.id, // Immutable
    updated_at: new Date().toISOString(),
  };

  db.reminders[index] = updated;
  writeDb(db);

  res.json({ reminder: updated });
});

// Delete reminder
app.delete('/api/reminders/:id', authenticate, (req, res) => {
  const { id } = req.params;
  const db = readDb();

  const initialCount = db.reminders.length;
  db.reminders = db.reminders.filter((r) => !(r.id === id && r.user_id === req.user.id));

  if (db.reminders.length === initialCount) {
    return res.status(404).json({ error: 'Reminder not found or unauthorized.' });
  }

  writeDb(db);
  res.json({ success: true, message: 'Reminder deleted.' });
});

// Clear all completed reminders for user
app.post('/api/reminders/clear-completed', authenticate, (req, res) => {
  const db = readDb();
  const beforeCount = db.reminders.length;
  db.reminders = db.reminders.filter((r) => !(r.user_id === req.user.id && r.status === 'completed'));
  const removed = beforeCount - db.reminders.length;
  writeDb(db);
  res.json({ success: true, removedCount: removed });
});

// ==========================================
// PLACES ENDPOINTS (User Partitioned)
// ==========================================

// Get user places
app.get('/api/places', authenticate, (req, res) => {
  const db = readDb();
  const userPlaces = db.places.filter((p) => p.user_id === req.user.id);
  res.json({ places: userPlaces });
});

// Add user place
app.post('/api/places', authenticate, (req, res) => {
  const { name, type, address, latitude, longitude, radius_meters, icon } = req.body;
  if (!name || !type) {
    return res.status(400).json({ error: 'Place name and type are required.' });
  }

  const db = readDb();
  const newPlace = {
    id: req.body.id || `place-${Date.now()}`,
    user_id: req.user.id,
    name,
    type,
    address: address || '',
    latitude: latitude || 37.7749,
    longitude: longitude || -122.4194,
    radius_meters: radius_meters || 100,
    icon: icon || (type === 'home' ? 'home' : type === 'office' ? 'briefcase' : 'map-pin'),
  };

  db.places.push(newPlace);
  writeDb(db);
  res.status(201).json({ place: newPlace });
});

// Delete user place
app.delete('/api/places/:id', authenticate, (req, res) => {
  const { id } = req.params;
  const db = readDb();
  db.places = db.places.filter((p) => !(p.id === id && p.user_id === req.user.id));
  writeDb(db);
  res.json({ success: true, message: 'Place deleted.' });
});

// ==========================================
// PATTERNS / HABIT AI ENDPOINTS
// ==========================================

// Get patterns for user
app.get('/api/patterns', authenticate, (req, res) => {
  const db = readDb();
  const userPatterns = db.patterns.filter((p) => p.user_id === req.user.id);
  res.json({ patterns: userPatterns });
});

// Save / update pattern
app.post('/api/patterns', authenticate, (req, res) => {
  const pattern = req.body;
  const db = readDb();

  const index = db.patterns.findIndex((p) => p.id === pattern.id && p.user_id === req.user.id);
  const patternToSave = {
    ...pattern,
    user_id: req.user.id,
    last_evaluated_at: new Date().toISOString(),
  };

  if (index !== -1) {
    db.patterns[index] = patternToSave;
  } else {
    db.patterns.push(patternToSave);
  }

  writeDb(db);
  res.json({ pattern: patternToSave });
});

// AI Pattern Re-analysis endpoint
app.post('/api/patterns/analyze', authenticate, (req, res) => {
  const db = readDb();
  const userReminders = db.reminders.filter((r) => r.user_id === req.user.id);
  const existingPatterns = db.patterns.filter((p) => p.user_id === req.user.id);

  // Analyze frequency of completed reminders
  const completed = userReminders.filter((r) => r.status === 'completed');
  
  // If user completed gym or charger items, boost confidence
  const updatedPatterns = existingPatterns.map((pat) => {
    const relevantCount = completed.filter((c) =>
      c.raw_text.toLowerCase().includes(pat.proposed_action.toLowerCase().split(' ')[0])
    ).length;
    return {
      ...pat,
      confidence: Math.min(0.98, pat.confidence + relevantCount * 0.05),
      last_evaluated_at: new Date().toISOString(),
    };
  });

  // Write back
  db.patterns = db.patterns.map((p) => {
    if (p.user_id === req.user.id) {
      const match = updatedPatterns.find((up) => up.id === p.id);
      return match || p;
    }
    return p;
  });

  writeDb(db);
  res.json({ patterns: updatedPatterns });
});

// ==========================================
// SETTINGS ENDPOINTS
// ==========================================

app.get('/api/settings', authenticate, (req, res) => {
  const db = readDb();
  const userSettings = db.settings?.[req.user.id] || {
    quiet_hours_enabled: true,
    quiet_hours_start: '22:00',
    quiet_hours_end: '07:30',
    morning_brief_time: '08:00',
    sound_enabled: true,
    haptic_enabled: true,
    ai_provider: 'local_smart_parser',
  };
  res.json({ settings: userSettings });
});

app.put('/api/settings', authenticate, (req, res) => {
  const db = readDb();
  if (!db.settings) db.settings = {};
  db.settings[req.user.id] = {
    ...db.settings[req.user.id],
    ...req.body,
  };
  writeDb(db);
  res.json({ settings: db.settings[req.user.id] });
});

// Reset Database to original demo state
app.post('/api/db/reset', (req, res) => {
  const initial = getInitialDatabase();
  writeDb(initial);
  res.json({ message: 'Database reset to default seed successfully.' });
});

// Serve built frontend (dist/) when available so `npm start` runs the full app at one URL
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// JSON / Express error handler
app.use((err, req, res, _next) => {
  console.error('Server error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error.',
  });
});

// Start Express server
const _server = app.listen(PORT, () => {
  console.log(`=========================================`);
  console.log(`🚀 Smart Reminder API running on http://localhost:${PORT}`);
  console.log(`📡 Connected & Ready for Frontend requests`);
  console.log(`👥 Demo Accounts:`);
  console.log(`   - syed@example.com (Syed Arshad) [id: usr_syed_arshad]`);
  console.log(`   - sarah@tech.co (Sarah Chen)   [id: usr_sarah_chen]`);
  console.log(`=========================================`);
});

export default app;
