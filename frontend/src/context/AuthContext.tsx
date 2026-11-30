import React, { createContext, useCallback, useContext, useState } from 'react';
import type { AdminUser, LanguageCode, StudentProfile } from '../types.ts';
import { getSavedLanguage, saveLanguage } from '../lib/device.ts';
import { apiRequest } from '../lib/api.ts';

interface AuthContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;

  // Student auth (in-memory JWT only, never persisted to localStorage)
  studentToken: string | null;
  student: StudentProfile | null;
  setStudentSession: (token: string, profile: StudentProfile) => void;
  updateStudentProfile: (profile: StudentProfile) => void;
  logoutStudent: () => void;

  // Admin auth (in-memory JWT only, never persisted to localStorage)
  adminToken: string | null;
  admin: AdminUser | null;
  setAdminSession: (token: string, admin: AdminUser) => void;
  logoutAdmin: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(() => getSavedLanguage());
  const [studentToken, setStudentToken] = useState<string | null>(null);
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminUser | null>(null);

  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      saveLanguage(lang);
      if (studentToken && student) {
        setStudent((prev) => (prev ? { ...prev, language: lang } : prev));
        apiRequest('/api/auth/me', {
          method: 'PATCH',
          token: studentToken,
          body: { language: lang },
        }).catch(() => {
          // non-fatal sync
        });
      }
    },
    [studentToken, student]
  );

  const setStudentSession = useCallback((token: string, profile: StudentProfile) => {
    setStudentToken(token);
    setStudent(profile);
    if (profile.language) {
      setLanguageState(profile.language);
      saveLanguage(profile.language);
    }
  }, []);

  const updateStudentProfile = useCallback((profile: StudentProfile) => {
    setStudent(profile);
    if (profile.language) {
      setLanguageState(profile.language);
      saveLanguage(profile.language);
    }
  }, []);

  const logoutStudent = useCallback(() => {
    setStudentToken(null);
    setStudent(null);
  }, []);

  const setAdminSession = useCallback((token: string, adminUser: AdminUser) => {
    setAdminToken(token);
    setAdmin(adminUser);
  }, []);

  const logoutAdmin = useCallback(() => {
    setAdminToken(null);
    setAdmin(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        language,
        setLanguage,
        studentToken,
        student,
        setStudentSession,
        updateStudentProfile,
        logoutStudent,
        adminToken,
        admin,
        setAdminSession,
        logoutAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
