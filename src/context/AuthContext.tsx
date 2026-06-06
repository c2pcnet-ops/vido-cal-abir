import React, { createContext, useContext, useState, useEffect } from 'react';

type User = {
  id: string;
  name: string;
  email: string;
  photoURL?: string;
};

type Notice = {
  id: string;
  message: string;
  date: string;
};

interface AuthContextType {
  user: User | null;
  notices: Notice[];
  token: string | null;
  siteName: string;
  siteTitle: string;
  contactEmail: string;
  contactTelegram: string;
  login: (token: string, user: User, notices: Notice[]) => void;
  logout: () => void;
  updateSiteName: (name: string) => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [isLoading, setIsLoading] = useState(true);
  const [siteName, setSiteName] = useState<string>('ZoomClon');
  const [siteTitle, setSiteTitle] = useState<string>('ZoomClon Video Meetings');
  const [contactEmail, setContactEmail] = useState<string>('admin@example.com');
  const [contactTelegram, setContactTelegram] = useState<string>('https://t.me/telegram');

  useEffect(() => {
    fetch('/api/settings').then(res => res.json()).then(data => {
      if (data.siteName) setSiteName(data.siteName);
      if (data.siteTitle) {
        setSiteTitle(data.siteTitle);
        document.title = data.siteTitle;
      }
      if (data.contactEmail) setContactEmail(data.contactEmail);
      if (data.contactTelegram) setContactTelegram(data.contactTelegram);
    }).catch(console.error);

    if (token) {
      fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      })
      .then(res => {
        if (res.ok) {
          return res.json();
        }
        throw new Error('Invalid token');
      })
      .then(data => {
        if (data.user) {
          setUser(data.user);
          if (data.notices) setNotices(data.notices);
        } else {
          setUser(data);
        }
        setIsLoading(false);
      })
      .catch(() => {
        logout();
        setIsLoading(false);
      });
    } else {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    document.title = siteTitle;
  }, [siteTitle]);

  useEffect(() => {
    const handleSettingsUpdated = (e: any) => {
      if (e.detail?.siteName) setSiteName(e.detail.siteName);
      if (e.detail?.siteTitle) setSiteTitle(e.detail.siteTitle);
      if (e.detail?.contactEmail) setContactEmail(e.detail.contactEmail);
      if (e.detail?.contactTelegram) setContactTelegram(e.detail.contactTelegram);
    };
    window.addEventListener('settingsUpdated', handleSettingsUpdated);
    return () => window.removeEventListener('settingsUpdated', handleSettingsUpdated);
  }, []);

  const login = (newToken: string, newUser: User, newNotices: Notice[]) => {
    localStorage.setItem('token', newToken);
    setToken(newToken);
    setUser(newUser);
    setNotices(newNotices);
  };

  const logout = () => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    setNotices([]);
  };

  const updateSiteName = (name: string) => setSiteName(name);

  return (
    <AuthContext.Provider value={{ user, notices, token, siteName, siteTitle, contactEmail, contactTelegram, login, logout, updateSiteName, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
