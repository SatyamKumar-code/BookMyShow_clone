import { useEffect, useState } from 'react';
import { X, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { authApi } from '../api/authApi.js';
import { useAuth } from '../context/AuthContext.jsx';

export function AuthModal() {
  const {
    isAuthModalOpen,
    authModalMode,
    setAuthModalMode,
    closeAuthModal,
    login,
    verifyLogin2fa,
    register,
    selectedCity,
    isSubmittingAuth,
  } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [adminCode, setAdminCode] = useState('');
  const [showAdminCode, setShowAdminCode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [infoMessage, setInfoMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setErrorMessage('');
    setInfoMessage('');
  }, [authModalMode, isAuthModalOpen]);

  if (!isAuthModalOpen) return null;

  const isRegister = authModalMode === 'register';
  const isForgot = authModalMode === 'forgot';
  const isReset = authModalMode === 'reset';
  const is2fa = authModalMode === '2fa';

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage('');
    setInfoMessage('');

    try {
      if (isForgot) {
        setResetBusy(true);
        const res = await authApi.forgotPassword(email);
        setInfoMessage(
          res.devOtpPreview
            ? `${res.message} (Dev OTP: ${res.devOtpPreview})`
            : res.message
        );
        setAuthModalMode('reset');
        return;
      }

      if (isReset) {
        setResetBusy(true);
        const res = await authApi.resetPassword({
          email,
          otp: otpInput,
          newPassword,
        });
        setInfoMessage(res.message);
        setOtpInput('');
        setNewPassword('');
        setPassword('');
        setAuthModalMode('login');
        return;
      }

      if (is2fa) {
        await verifyLogin2fa({ email, otp: otpInput });
        setOtpInput('');
        setPassword('');
        return;
      }

      if (isRegister) {
        await register({
          name,
          email,
          password,
          preferredCity: selectedCity,
          ...(referralCode.trim() ? { referralCode: referralCode.trim().toUpperCase() } : {}),
          ...(showAdminCode && adminCode.trim() ? { adminCode: adminCode.trim() } : {}),
        });
      } else {
        const res = await login({ email, password });
        if (res?.requiresTwoFactor) {
          setOtpInput('');
          setAuthModalMode('2fa');
          setInfoMessage(
            res.devOtpPreview
              ? `${res.message} (Dev OTP: ${res.devOtpPreview})`
              : res.message
          );
          return;
        }
      }
      setName('');
      setPassword('');
      setReferralCode('');
      setAdminCode('');
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setResetBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[1px]"
      onClick={closeAuthModal}
    >
      <div
        className="relative w-full max-w-md rounded-xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={closeAuthModal}
          className="absolute right-4 top-4 rounded-full p-1 text-bms-muted hover:bg-gray-100 hover:text-bms-text"
          aria-label="Close modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="text-center">
          <div className="inline-flex items-center text-xl font-bold tracking-tight text-bms-slate">
            book<span className="mx-0.5 rounded bg-bms-crimson px-1.5 py-0.5 text-white">my</span>show
          </div>
          <h2 className="mt-3 text-lg font-bold text-bms-text">
            {is2fa
              ? 'Enter 2FA Security Code'
              : isForgot
                ? 'Forgot Password?'
                : isReset
                  ? 'Verify OTP & Reset Password'
                  : isRegister
                    ? 'Create your account'
                    : 'Sign in to continue'}
          </h2>
          <p className="mt-0.5 text-xs text-bms-muted">
            {is2fa || isForgot || isReset
              ? 'Verify your identity via 6-digit Email OTP'
              : 'Book movies, concerts & live shows in seconds'}
          </p>
        </div>

        {/* Mode Switcher */}
        {!isForgot && !isReset && !is2fa && (
          <div className="mt-5 grid grid-cols-2 rounded-lg bg-gray-100 p-1 text-sm font-medium">
            <button
              type="button"
              onClick={() => setAuthModalMode('login')}
              className={`rounded-md py-1.5 transition ${
                !isRegister ? 'bg-white text-bms-text shadow-sm' : 'text-bms-muted hover:text-bms-text'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setAuthModalMode('register')}
              className={`rounded-md py-1.5 transition ${
                isRegister ? 'bg-white text-bms-text shadow-sm' : 'text-bms-muted hover:text-bms-text'
              }`}
            >
              Register
            </button>
          </div>
        )}

        {infoMessage && (
          <div className="mt-4 rounded-md border border-bms-green/30 bg-bms-green/10 px-3 py-2 text-xs font-medium text-bms-green">
            {infoMessage}
          </div>
        )}

        {errorMessage && (
          <div className="mt-4 rounded-md border border-bms-crimson/30 bg-bms-crimson/10 px-3 py-2 text-xs font-medium text-bms-crimson">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {isRegister && (
            <div>
              <label className="block text-xs font-medium text-bms-muted">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-bms-text outline-none focus:border-bms-crimson focus:ring-1 focus:ring-bms-crimson"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-bms-muted">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-bms-text outline-none focus:border-bms-crimson focus:ring-1 focus:ring-bms-crimson"
            />
          </div>

          {is2fa && (
            <div>
              <label className="block text-xs font-medium text-bms-muted">
                6-Digit Login Verification OTP
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-sm tracking-widest text-bms-text outline-none focus:border-bms-crimson focus:ring-1 focus:ring-bms-crimson"
              />
            </div>
          )}

          {isReset && (
            <>
              <div>
                <label className="block text-xs font-medium text-bms-muted">6-Digit Email OTP</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-sm tracking-widest text-bms-text outline-none focus:border-bms-crimson focus:ring-1 focus:ring-bms-crimson"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-bms-muted">New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-bms-text outline-none focus:border-bms-crimson focus:ring-1 focus:ring-bms-crimson"
                />
              </div>
            </>
          )}

          {!isForgot && !isReset && !is2fa && (
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-bms-muted">Password</label>
                {!isRegister && (
                  <button
                    type="button"
                    onClick={() => setAuthModalMode('forgot')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-bms-crimson hover:underline"
                  >
                    <KeyRound className="h-3 w-3" /> Forgot Password?
                  </button>
                )}
              </div>
              <div className="relative mt-1">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 pr-10 text-sm text-bms-text outline-none focus:border-bms-crimson focus:ring-1 focus:ring-bms-crimson"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-bms-muted hover:text-bms-text"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {isRegister && (
            <div>
              <label className="block text-xs font-medium text-bms-muted">
                Referral Code <span className="text-[11px] font-normal">(optional — Earn ₹100 BMS Wallet)</span>
              </label>
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                placeholder="e.g. BMSAARA9F2A"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-xs uppercase text-bms-text outline-none focus:border-bms-crimson focus:ring-1 focus:ring-bms-crimson"
              />
            </div>
          )}

          {isRegister && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowAdminCode((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-bms-muted hover:text-bms-text"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-bms-crimson" />
                {showAdminCode ? 'Hide Admin Invite Code' : 'Registering as an Event Admin?'}
              </button>

              {showAdminCode && (
                <input
                  type="text"
                  value={adminCode}
                  onChange={(e) => setAdminCode(e.target.value)}
                  placeholder="Enter admin invite code"
                  className="mt-2 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-bms-text outline-none focus:border-bms-crimson focus:ring-1 focus:ring-bms-crimson"
                />
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmittingAuth || resetBusy}
            className="mt-2 w-full rounded-md bg-bms-crimson py-2.5 text-sm font-semibold text-white transition hover:bg-bms-crimson-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmittingAuth || resetBusy
              ? 'Please wait...'
              : is2fa
                ? 'Verify & Complete Sign In'
                : isForgot
                  ? 'Send 6-Digit OTP'
                  : isReset
                    ? 'Reset Password'
                    : isRegister
                      ? 'Create Account'
                      : 'Sign In'}
          </button>

          {(isForgot || isReset || is2fa) && (
            <button
              type="button"
              onClick={() => setAuthModalMode('login')}
              className="w-full text-center text-xs font-semibold text-bms-muted hover:text-bms-text"
            >
              Back to Sign In
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
