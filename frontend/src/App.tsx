import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './components/ui/Toast.tsx';
import { VoiceClickController } from './components/student/VoiceClickController.tsx';

// Student Pages
import { LandingPage } from './pages/student/LandingPage.tsx';
import { ProfilesPage } from './pages/student/ProfilesPage.tsx';
import { SignupPage } from './pages/student/SignupPage.tsx';
import { LoginPage } from './pages/student/LoginPage.tsx';
import { ForgotPinPage } from './pages/student/ForgotPinPage.tsx';
import { HomePage } from './pages/student/HomePage.tsx';
import { SubjectPage } from './pages/student/SubjectPage.tsx';
import { LearnPage } from './pages/student/LearnPage.tsx';
import { QuizPage } from './pages/student/QuizPage.tsx';
import { SummaryPage } from './pages/student/SummaryPage.tsx';
import { SettingsPage } from './pages/student/SettingsPage.tsx';

// Admin Pages
import { AdminLayout } from './pages/admin/AdminLayout.tsx';
import { AdminLoginPage } from './pages/admin/AdminLoginPage.tsx';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage.tsx';
import { AdminStandardsPage } from './pages/admin/AdminStandardsPage.tsx';
import { AdminSubjectsPage } from './pages/admin/AdminSubjectsPage.tsx';
import { AdminChaptersPage } from './pages/admin/AdminChaptersPage.tsx';
import { AdminLessonStudioPage } from './pages/admin/AdminLessonStudioPage.tsx';
import { AdminQuestionsPage } from './pages/admin/AdminQuestionsPage.tsx';
import { AdminStudentsPage } from './pages/admin/AdminStudentsPage.tsx';
import { AdminStudentDetailPage } from './pages/admin/AdminStudentDetailPage.tsx';
import { AdminAdminsPage } from './pages/admin/AdminAdminsPage.tsx';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage.tsx';

function StudentRoute({ children }: { children: React.ReactElement }) {
  const { studentToken, student } = useAuth();
  if (!studentToken || !student) {
    return <Navigate to="/profiles" replace />;
  }
  return children;
}

function AdminRoute({ children }: { children: React.ReactElement }) {
  const { adminToken, admin } = useAuth();
  if (!adminToken || !admin) {
    return <Navigate to="/admin/login" replace />;
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Student Entry & Auth */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/profiles" element={<ProfilesPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-pin" element={<ForgotPinPage />} />

            {/* Protected Student App */}
            <Route
              path="/home"
              element={
                <StudentRoute>
                  <HomePage />
                </StudentRoute>
              }
            />
            <Route
              path="/subject/:subjectId"
              element={
                <StudentRoute>
                  <SubjectPage />
                </StudentRoute>
              }
            />
            <Route
              path="/learn/:chapterId"
              element={
                <StudentRoute>
                  <LearnPage />
                </StudentRoute>
              }
            />
            <Route
              path="/quiz/:chapterId"
              element={
                <StudentRoute>
                  <QuizPage />
                </StudentRoute>
              }
            />
            <Route
              path="/summary/:sessionId"
              element={
                <StudentRoute>
                  <SummaryPage />
                </StudentRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <StudentRoute>
                  <SettingsPage />
                </StudentRoute>
              }
            />

            {/* Admin Auth & Protected Admin Panel */}
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <AdminLayout />
                </AdminRoute>
              }
            >
              <Route index element={<AdminDashboardPage />} />
              <Route path="standards" element={<AdminStandardsPage />} />
              <Route path="subjects" element={<AdminSubjectsPage />} />
              <Route path="chapters" element={<AdminChaptersPage />} />
              <Route path="chapters/:chapterId/lesson" element={<AdminLessonStudioPage />} />
              <Route path="questions" element={<AdminQuestionsPage />} />
              <Route path="students" element={<AdminStudentsPage />} />
              <Route path="students/:studentId" element={<AdminStudentDetailPage />} />
              <Route path="admins" element={<AdminAdminsPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <VoiceClickController />
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
