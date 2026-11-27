import React, { useState } from 'react';
import { GraduationCap, KeyRound, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { campusApi, ApiError } from '../lib/apiClient';
import type { UserProfile } from '../types/campus';

interface AuthGateViewProps {
  onAuthenticated: (user: UserProfile, bootstrapAdminAvailable: boolean) => void;
}

type AuthTab = 'login' | 'register' | 'reset';

const BRANCH_OPTIONS = [
  { id: 'br-cse', label: 'CSE — Computer Science & Engineering' },
  { id: 'br-cse-ds', label: 'CSE-DS — CSE – Data Science' },
  { id: 'br-ise', label: 'ISE — Information Science & Engineering' },
  { id: 'br-aiml', label: 'AIML — AI & Machine Learning' },
  { id: 'br-ece', label: 'ECE — Electronics & Communication' },
];

const SEM_OPTIONS = [
  { id: 'sem-1', label: 'Semester 1 (1st Year)' },
  { id: 'sem-2', label: 'Semester 2 (1st Year)' },
  { id: 'sem-3', label: 'Semester 3 (2nd Year)' },
  { id: 'sem-4', label: 'Semester 4 (2nd Year)' },
  { id: 'sem-5', label: 'Semester 5 (3rd Year)' },
  { id: 'sem-6', label: 'Semester 6 (3rd Year)' },
];

export function AuthGateView({ onAuthenticated }: AuthGateViewProps) {
  const [tab, setTab] = useState<AuthTab>('register');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regUsn, setRegUsn] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regBranchId, setRegBranchId] = useState('br-cse');
  const [regSemesterId, setRegSemesterId] = useState('sem-3');
  const [regSchemeId, setRegSchemeId] = useState('sch-2022');

  // Password reset fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [previewResetCode, setPreviewResetCode] = useState<string | null>(null);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setError(null);
    setInfo(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await campusApi.login({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      onAuthenticated(res.user, res.bootstrapAdminAvailable);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    setLoading(true);
    try {
      const res = await campusApi.register({
        name: regName.trim(),
        usn: regUsn.trim().toUpperCase(),
        email: regEmail.trim(),
        password: regPassword,
        branchId: regBranchId,
        semesterId: regSemesterId,
        schemeId: regSchemeId,
      });
      onAuthenticated(res.user, res.bootstrapAdminAvailable);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create student account.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setPreviewResetCode(null);
    setLoading(true);
    try {
      const res = await campusApi.requestPasswordReset(resetEmail.trim());
      setInfo(res.message);
      if (res.previewResetToken) {
        setPreviewResetCode(res.previewResetToken);
        setResetToken(res.previewResetToken);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Password reset request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await campusApi.confirmPasswordReset(resetToken.trim(), resetNewPassword);
      setInfo(res.message);
      setPreviewResetCode(null);
      setResetToken('');
      setResetNewPassword('');
      setTab('login');
      setLoginEmail(resetEmail.trim());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
        {/* Left Identity Column */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-6 sm:p-8 flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-blue-600 text-white shrink-0">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <div className="font-display text-base font-bold leading-tight">
                  Campus Companion
                </div>
                <div className="font-mono text-[11px] text-slate-400">
                  NHCE · Bengaluru, India
                </div>
              </div>
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight leading-snug pt-2">
              Your Engineering Journey, Connected.
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Access verified 1st &amp; 2nd Year NHCE Google Drive resources, Exam Survival PYQs,
              Lab Viva prep, GPA projection, weekly timetables, and QR-verified campus events in one
              account-protected workspace.
            </p>
          </div>

          <div className="space-y-2.5 border-t border-slate-800 pt-5 text-xs text-slate-300">
            <div className="flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Passwords are salted &amp; hashed server-side with <span className="font-mono">scrypt</span>.
                New registrations receive the <strong className="text-white">Student</strong> role automatically.
              </span>
            </div>
            <div className="font-mono text-[11px] text-slate-400">
              New Horizon College of Engineering · Autonomous
            </div>
          </div>
        </div>

        {/* Right Auth Forms Column */}
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
          {/* Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <button
              type="button"
              onClick={() => switchTab('register')}
              aria-label="Switch to Create Student Account tab"
              className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                tab === 'register'
                  ? 'bg-blue-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Create Account
            </button>
            <button
              type="button"
              onClick={() => switchTab('login')}
              aria-label="Switch to Sign In tab"
              className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                tab === 'login'
                  ? 'bg-blue-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchTab('reset')}
              aria-label="Switch to Reset Password tab"
              className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                tab === 'reset'
                  ? 'bg-blue-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Reset Password
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {error}
            </div>
          )}

          {info && (
            <div
              role="status"
              className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 space-y-1"
            >
              <div>{info}</div>
              {previewResetCode && (
                <div className="font-mono text-[11px] bg-white border border-emerald-200 rounded px-2 py-1 text-slate-800 break-all">
                  Reset Code: {previewResetCode}
                </div>
              )}
            </div>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Student Registration (NHCE)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  All self-registered accounts start with the <strong>Student</strong> role. Elevated roles can only be granted by authorized administrators.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g., Ananya Rao"
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reg-usn" className="block text-xs font-semibold text-slate-700 mb-1">
                    NHCE USN
                  </label>
                  <input
                    id="reg-usn"
                    type="text"
                    required
                    value={regUsn}
                    onChange={(e) => setRegUsn(e.target.value)}
                    placeholder="e.g., 1NH24CS042"
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    College Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="student@nhce.edu.in"
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reg-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                    Password (min 8 characters)
                  </label>
                  <input
                    id="reg-pass"
                    type="password"
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="reg-branch" className="block text-xs font-semibold text-slate-700 mb-1">
                    Branch
                  </label>
                  <select
                    id="reg-branch"
                    value={regBranchId}
                    onChange={(e) => setRegBranchId(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    {BRANCH_OPTIONS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-sem" className="block text-xs font-semibold text-slate-700 mb-1">
                    Semester
                  </label>
                  <select
                    id="reg-sem"
                    value={regSemesterId}
                    onChange={(e) => setRegSemesterId(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    {SEM_OPTIONS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-scheme" className="block text-xs font-semibold text-slate-700 mb-1">
                    Scheme
                  </label>
                  <select
                    id="reg-scheme"
                    value={regSchemeId}
                    onChange={(e) => setRegSchemeId(e.target.value)}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                  >
                    <option value="sch-2022">2022 Autonomous</option>
                    <option value="sch-2024">2024 NEP</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                aria-label="Create Student Account"
                className="w-full h-10 rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-sm font-medium text-white"
              >
                {loading ? 'Creating Student Account…' : 'Create Student Account'}
              </button>
            </form>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Sign in to Campus Companion
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Use your registered NHCE account email and password.
                </p>
              </div>

              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="student@nhce.edu.in"
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="login-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  id="login-pass"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                aria-label="Sign in to account"
                className="w-full h-10 rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-sm font-medium text-white"
              >
                {loading ? 'Signing In…' : 'Sign In'}
              </button>
            </form>
          )}

          {tab === 'reset' && (
            <div className="space-y-5">
              <form onSubmit={handleRequestReset} className="space-y-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Reset Account Password
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Step 1: Request a 15-minute single-use password reset code.
                  </p>
                </div>
                <div className="flex gap-2">
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="Registered email address"
                    aria-label="Registered email for password reset"
                    className="flex-1 h-10 rounded-md border border-slate-300 px-3 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    aria-label="Request password reset code"
                    className="rounded-md border border-slate-300 bg-white hover:bg-slate-50 px-4 h-10 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
                  >
                    Request Code
                  </button>
                </div>
              </form>

              <form onSubmit={handleConfirmReset} className="space-y-3 border-t border-slate-200 pt-4">
                <p className="text-xs font-semibold text-slate-700">
                  Step 2: Enter reset code and choose a new password
                </p>
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset code"
                  aria-label="Password reset code"
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-xs font-mono"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="New password (min 8 characters)"
                  aria-label="New account password"
                  className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={loading}
                  aria-label="Confirm password reset"
                  className="w-full h-10 rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-sm font-medium text-white"
                >
                  Update Password
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
