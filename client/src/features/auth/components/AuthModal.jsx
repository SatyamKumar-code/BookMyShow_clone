import { useEffect, useState } from 'react';
import { X, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function AuthModal() {
  const {
    isAuthModalOpen,
    authModalMode,
    setAuthModalMode,
    closeAuthModal,
    login,
    register,
    selectedCity,
    isSubmittingAuth,
  } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminCode, setAdminCode] = useState('');
  const [showAdminCode, setShowAdminCode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setErrorMessage('');
  }, [authModalMode, isAuthModalOpen]);

  if (!isAuthModalOpen) return null;

  const isRegister = authModalMode === 'register';

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage('');

    try {
      if (isRegister) {
        await register({
          name,
          email,
          password,
          preferredCity: selectedCity,
          ...(showAdminCode && adminCode.trim() ? { adminCode: adminCode.trim() } : {}),
        });
      } else {
        await login({ email, password });
      }
      setName('');
      setPassword('');
      setAdminCode('');
    } catch (err) {
      setErrorMessage(err.message);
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
            {isRegister ? 'Create your account' : 'Sign in to continue'}
          </h2>
          <p className="mt-0.5 text-xs text-bms-muted">
            Book movies, concerts &amp; live shows in seconds
          </p>
        </div>

        {/* Mode Switcher */}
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

          <div>
            <label className="block text-xs font-medium text-bms-muted">Password</label>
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
            disabled={isSubmittingAuth}
            className="mt-2 w-full rounded-md bg-bms-crimson py-2.5 text-sm font-semibold text-white transition hover:bg-bms-crimson-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmittingAuth
              ? 'Please wait...'
              : isRegister
                ? 'Create Account'
                : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
