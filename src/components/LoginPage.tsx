import React, { useState, useEffect } from 'react';
import {
  Bell,
  Mail,
  Lock,
  User,
  ArrowRight,
  Eye,
  EyeOff,
  Sparkles,
  Shield,
  MapPin,
  Clock,
  AlertCircle,
  Server,
  UserCheck,
} from 'lucide-react';
import type { UserProfile, BackendSyncStatus } from '../types';
import { apiService } from '../services/apiService';
import { audioService } from '../services/audioService';

interface LoginPageProps {
  onLoginSuccess: (user: UserProfile, token: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [demoUsers, setDemoUsers] = useState<UserProfile[]>([]);
  const [backendStatus, setBackendStatus] = useState<BackendSyncStatus>({
    state: 'connecting',
    latencyMs: 0,
    lastSyncedAt: null,
  });

  // Fetch demo accounts and test backend health on mount
  useEffect(() => {
    apiService.checkHealth().then(() => {});
    apiService.getDemoUsers().then((users) => setDemoUsers(users));

    const unsubscribe = apiService.onSyncStatusChange((status) => {
      setBackendStatus(status);
    });

    return () => unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsLoading(true);
    audioService.triggerHaptic('medium');

    try {
      if (activeTab === 'login') {
        if (!email.trim() || !password.trim()) {
          throw new Error('Please enter both email and password.');
        }
        const { user, token } = await apiService.login(email.trim(), password);
        audioService.playCompleteChime();
        onLoginSuccess(user, token);
      } else {
        if (!name.trim()) {
          throw new Error('Please enter your full name.');
        }
        if (!email.trim() || !email.includes('@')) {
          throw new Error('Please enter a valid email address.');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        const { user, token } = await apiService.register(name.trim(), email.trim(), password);
        audioService.playCompleteChime();
        onLoginSuccess(user, token);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication failed. Please check credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickLogin = async (demoUser: UserProfile) => {
    setEmail(demoUser.email);
    setPassword('password123');
    setIsLoading(true);
    setErrorMessage(null);
    audioService.triggerHaptic('light');

    try {
      const { user, token } = await apiService.login(demoUser.email, 'password123');
      audioService.playCompleteChime();
      onLoginSuccess(user, token);
    } catch (err: any) {
      setErrorMessage(err.message || 'Login failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const isConnected = backendStatus.state === 'connected';

  return (
    <div className="login-page-wrapper">
      {/* Background Animated Gradient Blobs */}
      <div className="login-bg-mesh" />

      <div className="login-container">
        {/* Top Backend Connectivity Banner */}
        <div className="login-backend-indicator">
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: isConnected ? '#10b981' : '#f59e0b',
                boxShadow: isConnected ? '0 0 8px #10b981' : '0 0 8px #f59e0b',
              }}
            />
            <Server size={12} color={isConnected ? '#06b6d4' : '#94a3b8'} />
            <span style={{ fontSize: '11px', color: isConnected ? '#e2e8f0' : '#f59e0b', fontWeight: 500 }}>
              {isConnected
                ? `Backend Online (Port 3001) • ${backendStatus.latencyMs}ms`
                : 'Offline Storage Fallback Ready'}
            </span>
          </div>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
            v2.4 Production
          </span>
        </div>

        {/* Brand Header */}
        <div className="login-brand-header">
          <div className="login-logo-glow">
            <div className="login-logo-circle">
              <Bell size={28} color="#38bdf8" />
            </div>
            <Sparkles size={16} className="login-sparkle-badge" color="#c084fc" />
          </div>
          <h1 className="login-title">Smart Reminder</h1>
          <p className="login-subtitle">
            Context-aware alerts, geofences & AI habit intelligence tailored to your unique ID.
          </p>
        </div>

        {/* Auth Glass Card */}
        <div className="login-card">
          {/* Tab Switcher */}
          <div className="login-tab-bar">
            <button
              type="button"
              id="login-tab-signin"
              className={`login-tab-btn ${activeTab === 'login' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('login');
                setErrorMessage(null);
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              id="login-tab-signup"
              className={`login-tab-btn ${activeTab === 'register' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('register');
                setErrorMessage(null);
              }}
            >
              Create Account
            </button>
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="login-error-alert">
              <AlertCircle size={16} color="#f43f5e" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="login-form">
            {activeTab === 'register' && (
              <div className="login-input-group">
                <label className="login-input-label" htmlFor="register-name">
                  Full Name
                </label>
                <div className="login-input-wrapper">
                  <User size={16} className="login-input-icon" />
                  <input
                    id="register-name"
                    type="text"
                    required
                    placeholder="e.g. Syed Arshad"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="login-input"
                  />
                </div>
              </div>
            )}

            <div className="login-input-group">
              <label className="login-input-label" htmlFor="auth-email">
                Email Address
              </label>
              <div className="login-input-wrapper">
                <Mail size={16} className="login-input-icon" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="login-input"
                />
              </div>
            </div>

            <div className="login-input-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="login-input-label" htmlFor="auth-password">
                  Password
                </label>
                {activeTab === 'login' && (
                  <span
                    style={{ fontSize: '11px', color: '#38bdf8', cursor: 'pointer' }}
                    onClick={() => alert('Demo passwords for demo users: "password123"')}
                  >
                    Forgot?
                  </span>
                )}
              </div>
              <div className="login-input-wrapper">
                <Lock size={16} className="login-input-icon" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder={activeTab === 'register' ? 'Min 6 characters' : 'Enter your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="login-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="login-password-toggle"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {activeTab === 'register' && (
              <div className="login-privacy-note">
                <Shield size={13} color="#a855f7" />
                <span>
                  Your account gets an isolated User ID (<code>usr_...</code>). Reminders and habits are strictly partitioned.
                </span>
              </div>
            )}

            {activeTab === 'login' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '4px 0' }}>
                <input
                  type="checkbox"
                  id="remember-me"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  style={{ accentColor: '#06b6d4', cursor: 'pointer' }}
                />
                <label htmlFor="remember-me" style={{ fontSize: '12px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  Keep me signed in on this device
                </label>
              </div>
            )}

            <button
              type="submit"
              id="login-submit-btn"
              disabled={isLoading}
              className="login-submit-btn"
            >
              {isLoading ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div className="spinner-dots" />
                  <span>{activeTab === 'login' ? 'Signing In...' : 'Generating Account & ID...'}</span>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                  <span>{activeTab === 'login' ? 'Sign In to Reminders' : 'Create Account & Continue'}</span>
                  <ArrowRight size={16} />
                </div>
              )}
            </button>
          </form>

          {/* Quick Demo Switcher */}
          <div className="login-divider">
            <span>or instant 1-click demo login</span>
          </div>

          <div className="login-demo-grid">
            {demoUsers.map((user) => (
              <button
                key={user.id}
                type="button"
                id={`demo-user-${user.id}`}
                onClick={() => handleQuickLogin(user)}
                disabled={isLoading}
                className="login-demo-card"
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <img
                    src={user.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${user.name}`}
                    alt={user.name}
                    className="login-demo-avatar"
                  />
                  <div style={{ textAlign: 'left' }}>
                    <div className="login-demo-name">{user.name}</div>
                    <div className="login-demo-email">{user.email}</div>
                    <div className="login-demo-id">ID: {user.id}</div>
                  </div>
                </div>
                <UserCheck size={16} className="login-demo-arrow" />
              </button>
            ))}
          </div>
        </div>

        {/* Feature Highlights Footer */}
        <div className="login-features-grid">
          <div className="login-feature-item">
            <MapPin size={18} color="#06b6d4" />
            <div>
              <h4>Context Geofences</h4>
              <p>Alerts trigger on exit/entry at Home, Office, Gym</p>
            </div>
          </div>
          <div className="login-feature-item">
            <Sparkles size={18} color="#c084fc" />
            <div>
              <h4>Habit AI Learning</h4>
              <p>Detects patterns from your completed routines</p>
            </div>
          </div>
          <div className="login-feature-item">
            <Clock size={18} color="#10b981" />
            <div>
              <h4>Quiet Delivery</h4>
              <p>Batches non-urgent alerts into morning briefs</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
