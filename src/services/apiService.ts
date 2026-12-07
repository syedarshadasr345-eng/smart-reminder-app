import type {
  ReminderItem,
  Place,
  UserSummaryPattern,
  AppSettings,
  UserProfile,
  BackendSyncStatus,
} from '../types';
import { storageService } from './storageService';

const TOKEN_KEY = 'smart_reminders_auth_token';
const USER_KEY = 'smart_reminders_auth_user';

class ApiService {
  private baseUrl = '/api';
  private token: string | null = null;
  private currentUser: UserProfile | null = null;
  private syncListeners: ((status: BackendSyncStatus) => void)[] = [];
  private lastStatus: BackendSyncStatus = {
    state: 'connecting',
    latencyMs: 0,
    lastSyncedAt: null,
    error: null,
  };

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.token = localStorage.getItem(TOKEN_KEY);
        const storedUser = localStorage.getItem(USER_KEY);
        if (storedUser) {
          this.currentUser = JSON.parse(storedUser);
        } else {
          // Default to Syed Arshad on initial launch so app is immediately workable!
          const defaultUser: UserProfile = {
            id: 'usr_syed_arshad',
            name: 'Syed Arshad',
            email: 'syed@example.com',
            avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
            role: 'pro_member',
          };
          this.currentUser = defaultUser;
          this.token = 'smt_token_usr_syed_arshad_default';
          try {
            localStorage.setItem(USER_KEY, JSON.stringify(defaultUser));
            localStorage.setItem(TOKEN_KEY, this.token);
          } catch {
            // Ignore storage quota
          }
        }
      } catch {
        // Ignore localStorage error
      }
    }
  }

  // Event listener for backend status changes
  onSyncStatusChange(callback: (status: BackendSyncStatus) => void) {
    this.syncListeners.push(callback);
    callback(this.lastStatus);
    return () => {
      this.syncListeners = this.syncListeners.filter((cb) => cb !== callback);
    };
  }

  private updateSyncStatus(update: Partial<BackendSyncStatus>) {
    this.lastStatus = { ...this.lastStatus, ...update };
    for (const listener of this.syncListeners) {
      listener(this.lastStatus);
    }
  }

  getStoredToken(): string | null {
    return this.token;
  }

  getStoredUser(): UserProfile | null {
    return this.currentUser;
  }

  private setSession(user: UserProfile | null, token: string | null) {
    this.currentUser = user;
    this.token = token;
    if (typeof window !== 'undefined') {
      try {
        if (token && user) {
          localStorage.setItem(TOKEN_KEY, token);
          localStorage.setItem(USER_KEY, JSON.stringify(user));
        } else {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
        }
      } catch {
        // Storage unavailable
      }
    }
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    if (this.currentUser?.id) {
      headers['X-User-Id'] = this.currentUser.id;
    }
    return headers;
  }

  private async safeJson<T = any>(res: Response): Promise<T | null> {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return null;
    }
    try {
      return (await res.json()) as T;
    } catch {
      return null;
    }
  }

  private isOfflineError(err: unknown, status?: number): boolean {
    if (status && [502, 503, 504].includes(status)) return true;
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    return (
      msg.includes('fetch') ||
      msg.includes('network') ||
      msg.includes('offline') ||
      msg.includes('econnrefused') ||
      msg.includes('unexpected token')
    );
  }

  // Health check and latency probe
  async checkHealth(): Promise<{ ok: boolean; latency: number; data?: any }> {
    const start = performance.now();
    try {
      const res = await fetch(`${this.baseUrl}/health`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      const latency = Math.round(performance.now() - start);

      if (res.ok) {
        const data = await res.json();
        this.updateSyncStatus({
          state: 'connected',
          latencyMs: latency,
          lastSyncedAt: new Date().toISOString(),
          error: null,
        });
        return { ok: true, latency, data };
      } else {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch (err: any) {
      const latency = Math.round(performance.now() - start);
      this.updateSyncStatus({
        state: 'offline',
        latencyMs: latency,
        error: err.message || 'Cannot reach backend server',
      });
      return { ok: false, latency };
    }
  }

  // Auth: Fetch Demo Accounts
  async getDemoUsers(): Promise<UserProfile[]> {
    try {
      const res = await fetch(`${this.baseUrl}/auth/demo-users`, {
        headers: { 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        return data.users;
      }
    } catch {
      // Return built-in fallback demos if offline
    }
    return [
      {
        id: 'usr_syed_arshad',
        name: 'Syed Arshad',
        email: 'syed@example.com',
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
        role: 'pro_member',
      },
      {
        id: 'usr_sarah_chen',
        name: 'Sarah Chen',
        email: 'sarah@tech.co',
        avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
        role: 'member',
      },
    ];
  }

  // Auth: Register
  async register(name: string, email: string, password: string): Promise<{ user: UserProfile; token: string }> {
    let lastStatus: number | undefined;
    try {
      const res = await fetch(`${this.baseUrl}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      lastStatus = res.status;

      const data = await this.safeJson<{ user: UserProfile; token: string; error?: string }>(res);
      if (!res.ok) {
        if (lastStatus >= 500 || !data) {
          throw new Error('Backend server unreachable');
        }
        throw new Error(data.error || 'Registration failed');
      }
      if (!data?.user || !data?.token) {
        throw new Error('Backend server unreachable');
      }

      this.setSession(data.user, data.token);
      this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
      return { user: data.user, token: data.token };
    } catch (err: any) {
      // If backend is offline, create an offline local profile
      if (this.isOfflineError(err, lastStatus)) {
        const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 16);
        const fallbackUser: UserProfile = {
          id: `usr_${slug}_${Math.random().toString(36).substring(2, 6)}`,
          name,
          email,
          avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name)}`,
          role: 'member',
        };
        const fallbackToken = `smt_token_${fallbackUser.id}_offline`;
        this.setSession(fallbackUser, fallbackToken);
        this.updateSyncStatus({ state: 'offline', error: 'Offline local profile active' });
        return { user: fallbackUser, token: fallbackToken };
      }
      throw err;
    }
  }

  // Auth: Login
  async login(email: string, password: string): Promise<{ user: UserProfile; token: string }> {
    let lastStatus: number | undefined;
    try {
      const res = await fetch(`${this.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      lastStatus = res.status;

      const data = await this.safeJson<{ user: UserProfile; token: string; error?: string }>(res);
      if (!res.ok) {
        if (lastStatus >= 500 || !data) {
          throw new Error('Backend server unreachable');
        }
        throw new Error(data.error || 'Login failed');
      }
      if (!data?.user || !data?.token) {
        throw new Error('Backend server unreachable');
      }

      this.setSession(data.user, data.token);
      this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
      return { user: data.user, token: data.token };
    } catch (err: any) {
      // Offline fallback login for demo accounts
      if (this.isOfflineError(err, lastStatus)) {
        if (email.toLowerCase().includes('syed')) {
          const user: UserProfile = {
            id: 'usr_syed_arshad',
            name: 'Syed Arshad',
            email: 'syed@example.com',
            avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
            role: 'pro_member',
          };
          const token = `smt_token_usr_syed_arshad_offline`;
          this.setSession(user, token);
          this.updateSyncStatus({ state: 'offline', error: 'Offline demo login active' });
          return { user, token };
        } else if (email.toLowerCase().includes('sarah')) {
          const user: UserProfile = {
            id: 'usr_sarah_chen',
            name: 'Sarah Chen',
            email: 'sarah@tech.co',
            avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
            role: 'member',
          };
          const token = `smt_token_usr_sarah_chen_offline`;
          this.setSession(user, token);
          this.updateSyncStatus({ state: 'offline', error: 'Offline demo login active' });
          return { user, token };
        }
      }
      throw err;
    }
  }

  // Auth: Quick Login with profile
  async loginWithUser(user: UserProfile): Promise<{ user: UserProfile; token: string }> {
    return this.login(user.email, 'password123');
  }

  // Logout
  logout(): void {
    this.setSession(null, null);
  }

  // Reminders: GET
  async getReminders(): Promise<ReminderItem[]> {
    try {
      const res = await fetch(`${this.baseUrl}/reminders`, {
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString() });
        // Cache to storage with user prefix
        storageService.saveReminders(data.reminders, this.currentUser?.id);
        return data.reminders;
      }
    } catch {
      // Fallback to storage
    }
    return storageService.getReminders(this.currentUser?.id);
  }

  // Reminders: CREATE
  async createReminder(item: Partial<ReminderItem>): Promise<ReminderItem> {
    try {
      const res = await fetch(`${this.baseUrl}/reminders`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(item),
      });
      if (res.ok) {
        const data = await this.safeJson<{ reminder: ReminderItem }>(res);
        if (data?.reminder) {
          this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
          const current = storageService.getReminders(this.currentUser?.id);
          storageService.saveReminders(
            [data.reminder, ...current.filter((r) => r.id !== data.reminder.id)],
            this.currentUser?.id
          );
          return data.reminder;
        }
      }
    } catch {
      // Fallback
    }

    const fallbackItem: ReminderItem = {
      id: item.id || `rem-${Date.now()}`,
      user_id: this.currentUser?.id || 'usr_syed_arshad',
      raw_text: item.raw_text || '',
      parsed_action: item.parsed_action || item.raw_text || '',
      category: item.category || 'task',
      trigger_type: item.trigger_type || 'time',
      trigger_config: item.trigger_config || {},
      priority: item.priority || 'normal',
      status: 'pending',
      source: item.source || 'user_manual',
      suggested_reason: item.suggested_reason,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const current = storageService.getReminders(this.currentUser?.id);
    storageService.saveReminders([fallbackItem, ...current], this.currentUser?.id);
    return fallbackItem;
  }

  // Reminders: UPDATE
  async updateReminder(reminder: ReminderItem): Promise<ReminderItem> {
    try {
      const res = await fetch(`${this.baseUrl}/reminders/${reminder.id}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(reminder),
      });
      if (res.ok) {
        const data = await this.safeJson<{ reminder: ReminderItem }>(res);
        if (data?.reminder) {
          this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
          storageService.updateReminder(data.reminder, this.currentUser?.id);
          return data.reminder;
        }
      }
    } catch {
      // Fallback
    }

    storageService.updateReminder(reminder, this.currentUser?.id);
    return reminder;
  }

  // Reminders: DELETE
  async deleteReminder(id: string): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/reminders/${id}`, {
        method: 'DELETE',
        headers: this.getHeaders(),
      });
      if (res.ok) {
        this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
        const current = storageService.getReminders(this.currentUser?.id);
        storageService.saveReminders(current.filter((r) => r.id !== id), this.currentUser?.id);
        return true;
      }
    } catch {
      // Fallback
    }
    const current = storageService.getReminders(this.currentUser?.id);
    storageService.saveReminders(current.filter((r) => r.id !== id), this.currentUser?.id);
    return true;
  }

  // Reminders: Clear Completed
  async clearCompleted(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/reminders/clear-completed`, {
        method: 'POST',
        headers: this.getHeaders(),
      });
      if (res.ok) {
        this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
        const current = storageService.getReminders(this.currentUser?.id);
        storageService.saveReminders(current.filter((r) => r.status !== 'completed'), this.currentUser?.id);
        return true;
      }
    } catch {
      // Fallback
    }
    const current = storageService.getReminders(this.currentUser?.id);
    storageService.saveReminders(current.filter((r) => r.status !== 'completed'), this.currentUser?.id);
    return true;
  }

  // Places: GET
  async getPlaces(): Promise<Place[]> {
    try {
      const res = await fetch(`${this.baseUrl}/places`, {
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString() });
        storageService.savePlaces(data.places, this.currentUser?.id);
        return data.places;
      }
    } catch {
      // Fallback
    }
    return storageService.getPlaces(this.currentUser?.id);
  }

  // Places: ADD
  async addPlace(place: Place): Promise<Place> {
    try {
      const res = await fetch(`${this.baseUrl}/places`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(place),
      });
      if (res.ok) {
        const data = await this.safeJson<{ place: Place }>(res);
        if (data?.place) {
          this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
          storageService.addPlace(data.place, this.currentUser?.id);
          return data.place;
        }
      }
    } catch {
      // Fallback
    }
    storageService.addPlace(place, this.currentUser?.id);
    return place;
  }

  // Places: DELETE
  async deletePlace(placeId: string): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/places/${placeId}`, {
        method: 'DELETE',
        headers: this.getHeaders(),
      });
      if (res.ok) {
        this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
        storageService.deletePlace(placeId, this.currentUser?.id);
        return true;
      }
    } catch {
      // Fallback
    }
    storageService.deletePlace(placeId, this.currentUser?.id);
    return true;
  }

  // Patterns: GET
  async getPatterns(): Promise<UserSummaryPattern[]> {
    try {
      const res = await fetch(`${this.baseUrl}/patterns`, {
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const data = await this.safeJson<{ patterns: UserSummaryPattern[] }>(res);
        if (data?.patterns) {
          this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
          storageService.savePatterns(data.patterns, this.currentUser?.id);
          return data.patterns;
        }
      }
    } catch {
      // Fallback
    }
    return storageService.getPatterns(this.currentUser?.id);
  }

  // Patterns: SAVE
  async savePattern(pattern: UserSummaryPattern): Promise<UserSummaryPattern> {
    try {
      const res = await fetch(`${this.baseUrl}/patterns`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(pattern),
      });
      if (res.ok) {
        const data = await this.safeJson<{ pattern: UserSummaryPattern }>(res);
        if (data?.pattern) {
          this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
          const patterns = storageService.getPatterns(this.currentUser?.id);
          const next = patterns.some((p) => p.id === data.pattern.id)
            ? patterns.map((p) => (p.id === data.pattern.id ? data.pattern : p))
            : [...patterns, data.pattern];
          storageService.savePatterns(next, this.currentUser?.id);
          return data.pattern;
        }
      }
    } catch {
      // Fallback
    }
    const patterns = storageService.getPatterns(this.currentUser?.id);
    const next = patterns.some((p) => p.id === pattern.id)
      ? patterns.map((p) => (p.id === pattern.id ? pattern : p))
      : [...patterns, pattern];
    storageService.savePatterns(next, this.currentUser?.id);
    return pattern;
  }

  // Patterns: RE-ANALYZE via Backend AI
  async triggerAnalysis(): Promise<UserSummaryPattern[]> {
    try {
      const res = await fetch(`${this.baseUrl}/patterns/analyze`, {
        method: 'POST',
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const data = await this.safeJson<{ patterns: UserSummaryPattern[] }>(res);
        if (data?.patterns) {
          this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
          storageService.savePatterns(data.patterns, this.currentUser?.id);
          return data.patterns;
        }
      }
    } catch {
      // Fallback
    }
    return storageService.getPatterns(this.currentUser?.id);
  }

  // Settings: GET
  async getSettings(): Promise<AppSettings> {
    try {
      const res = await fetch(`${this.baseUrl}/settings`, {
        headers: this.getHeaders(),
      });
      if (res.ok) {
        const data = await this.safeJson<{ settings: AppSettings }>(res);
        if (data?.settings) {
          this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
          storageService.saveSettings(data.settings, this.currentUser?.id);
          return data.settings;
        }
      }
    } catch {
      // Fallback
    }
    return storageService.getSettings(this.currentUser?.id);
  }

  // Settings: SAVE
  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    try {
      const res = await fetch(`${this.baseUrl}/settings`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        const data = await this.safeJson<{ settings: AppSettings }>(res);
        if (data?.settings) {
          this.updateSyncStatus({ state: 'connected', lastSyncedAt: new Date().toISOString(), error: null });
          storageService.saveSettings(data.settings, this.currentUser?.id);
          return data.settings;
        }
      }
    } catch {
      // Fallback
    }
    storageService.saveSettings(settings, this.currentUser?.id);
    return settings;
  }

  // Reset Demo Data on Backend + Local Storage
  async resetDemoData(): Promise<void> {
    try {
      await fetch(`${this.baseUrl}/db/reset`, {
        method: 'POST',
        headers: this.getHeaders(),
      });
    } catch {
      // Offline fallback continues to local reset
    }
    storageService.resetToDefault(this.currentUser?.id);
  }
}

export const apiService = new ApiService();
