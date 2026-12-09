import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronDown, MapPin, Search, X } from 'lucide-react';
import { CITIES } from '../utils/constants.js';
import { useAuth } from '../../features/auth/context/AuthContext.jsx';
import { ProfileMenu } from '../../features/auth/components/ProfileMenu.jsx';
import { NotificationBell } from '../../features/notifications/components/NotificationBell.jsx';
import { getRoleHomePath } from './ProtectedRoute.jsx';

export function Navbar() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isAuthenticated, isAdmin, isStaff, selectedCity, changeCity, openAuthModal } =
    useAuth();
  const isOperationalRole = isAdmin || isStaff;
  const homePath = getRoleHomePath(user?.role);

  const [searchText, setSearchText] = useState(() => searchParams.get('search') || '');
  const [cityModalOpen, setCityModalOpen] = useState(false);

  useEffect(() => {
    setSearchText(searchParams.get('search') || '');
  }, [searchParams]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    const trimmed = searchText.trim();
    if (trimmed) {
      navigate(`/?search=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/');
    }
  }

  return (
    <>
      <header className="sticky top-0 z-40 bg-bms-slate text-white shadow-md">
        {/* Primary Header Bar */}
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex flex-1 items-center gap-5">
            <Link to={homePath} className="shrink-0 text-xl font-bold tracking-tight text-white">
              book
              <span className="mx-0.5 rounded bg-bms-crimson px-1.5 py-0.5 text-white">my</span>
              show
            </Link>

            {!isOperationalRole && (
              <form
                onSubmit={handleSearchSubmit}
                className="relative hidden max-w-lg flex-1 sm:block"
              >
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search for Movies, Events, Concerts & Sports"
                  className="w-full rounded-md bg-white py-1.5 pl-9 pr-8 text-sm text-bms-text placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-bms-crimson"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchText('');
                      navigate('/');
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-bms-text"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </form>
            )}
          </div>

          <div className="flex items-center gap-3">
            {!isOperationalRole && (
              <button
                type="button"
                onClick={() => setCityModalOpen(true)}
                className="flex items-center gap-1 rounded px-2 py-1 text-sm text-gray-200 transition hover:bg-white/10 hover:text-white"
              >
                <MapPin className="h-4 w-4 text-bms-crimson" />
                <span>{selectedCity}</span>
                <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
              </button>
            )}

            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                {!isOperationalRole && <NotificationBell />}
                <ProfileMenu />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="rounded bg-bms-crimson px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-bms-crimson-hover"
              >
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Secondary Sub-Nav Strip */}
        <nav className="border-t border-white/10 bg-[#222836] text-xs text-gray-300">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2">
            {isOperationalRole ? (
              <span className="font-medium text-gray-300">
                {isAdmin ? 'Admin Control Workspace' : 'Gate Staff Control Workspace'}
              </span>
            ) : (
              <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
                <Link to="/?category=Movie" className="whitespace-nowrap hover:text-white">
                  Movies
                </Link>
                <Link to="/?category=Concert" className="whitespace-nowrap hover:text-white">
                  Concerts
                </Link>
                <Link to="/?category=Comedy" className="whitespace-nowrap hover:text-white">
                  Comedy
                </Link>
                <Link to="/?category=Sports" className="whitespace-nowrap hover:text-white">
                  Sports
                </Link>
              </div>
            )}

            <div className="flex items-center gap-5">
              {!isOperationalRole && (
                <Link to="/bookings" className="whitespace-nowrap hover:text-white">
                  My Bookings
                </Link>
              )}
              {isStaff && (
                <Link
                  to="/staff"
                  className="whitespace-nowrap font-semibold text-emerald-400 hover:text-white"
                >
                  Gate Scanner
                </Link>
              )}
              {isAdmin && (
                <Link
                  to="/admin"
                  className="whitespace-nowrap font-semibold text-bms-crimson hover:text-white"
                >
                  Admin Studio
                </Link>
              )}
            </div>
          </div>
        </nav>
      </header>

      {/* City Picker Modal */}
      {cityModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-20"
          onClick={() => setCityModalOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-bms-text">Select your city</h3>
              <button
                type="button"
                onClick={() => setCityModalOpen(false)}
                className="rounded-full p-1 text-bms-muted hover:bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {CITIES.map((city) => {
                const active = city === selectedCity;
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => {
                      changeCity(city);
                      setCityModalOpen(false);
                    }}
                    className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? 'border-bms-crimson bg-bms-crimson/10 text-bms-crimson'
                        : 'border-gray-200 text-bms-text hover:border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
