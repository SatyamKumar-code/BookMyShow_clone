import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../../app/queryKeys.js';
import { CITIES } from '../../../shared/utils/constants.js';
import { useToast } from '../../../shared/components/Toast.jsx';
import { authApi } from '../api/authApi.js';

const CITY_STORAGE_KEY = 'bms_selected_city';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [selectedCity, setSelectedCity] = useState(() => {
    return localStorage.getItem(CITY_STORAGE_KEY) || CITIES[0];
  });
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');

  const { data: user, isLoading: isAuthLoading } = useQuery({
    queryKey: queryKeys.me,
    queryFn: authApi.getMe,
    retry: false,
  });

  useEffect(() => {
    if (user?.preferredCity && !localStorage.getItem(CITY_STORAGE_KEY)) {
      setSelectedCity(user.preferredCity);
      localStorage.setItem(CITY_STORAGE_KEY, user.preferredCity);
    }
  }, [user]);

  const openAuthModal = useCallback((mode = 'login') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  const completeLoginNavigation = useCallback(
    (loggedInUser) => {
      queryClient.setQueryData(queryKeys.me, loggedInUser);
      setIsAuthModalOpen(false);
      showToast(`Welcome back, ${loggedInUser.name}!`, 'success');
      if (loggedInUser.role === 'admin') {
        navigate('/admin', { replace: true });
      } else if (loggedInUser.role === 'staff') {
        navigate('/staff', { replace: true });
      }
    },
    [navigate, queryClient, showToast]
  );

  const loginMutation = useMutation({
    mutationFn: authApi.login,
    onSuccess: (res) => {
      if (res?.requiresTwoFactor) {
        return;
      }
      completeLoginNavigation(res?.user || res);
    },
  });

  const verify2faMutation = useMutation({
    mutationFn: authApi.verifyLogin2fa,
    onSuccess: completeLoginNavigation,
  });

  const registerMutation = useMutation({
    mutationFn: authApi.register,
    onSuccess: (createdUser) => {
      queryClient.setQueryData(queryKeys.me, createdUser);
      setIsAuthModalOpen(false);
      showToast(`Account created! Welcome, ${createdUser.name}.`, 'success');
      if (createdUser.role === 'admin') {
        navigate('/admin', { replace: true });
      }
    },
  });

  const logoutMutation = useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => {
      queryClient.setQueryData(queryKeys.me, null);
      queryClient.invalidateQueries({ queryKey: queryKeys.myBookings });
      showToast('Signed out successfully', 'info');
      navigate('/', { replace: true });
    },
  });

  const changeCity = useCallback(
    async (city) => {
      setSelectedCity(city);
      localStorage.setItem(CITY_STORAGE_KEY, city);
      if (user) {
        try {
          const updated = await authApi.updateCity(city);
          queryClient.setQueryData(queryKeys.me, updated);
        } catch {
          // Keep local selection even if background profile sync fails
        }
      }
    },
    [user, queryClient]
  );

  return (
    <AuthContext.Provider
      value={{
        user: user || null,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        isStaff: user?.role === 'staff',
        isAuthLoading,
        selectedCity,
        changeCity,
        isAuthModalOpen,
        authModalMode,
        setAuthModalMode,
        openAuthModal,
        closeAuthModal,
        login: loginMutation.mutateAsync,
        verifyLogin2fa: verify2faMutation.mutateAsync,
        register: registerMutation.mutateAsync,
        logout: logoutMutation.mutateAsync,
        isSubmittingAuth:
          loginMutation.isPending || verify2faMutation.isPending || registerMutation.isPending,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
