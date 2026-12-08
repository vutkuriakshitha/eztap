import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Onboarding from './components/Onboarding';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';
import Landing from './pages/Landing';
import { configError } from './lib/firebase';

// Every other page is its own small file, downloaded only when it is opened.
const Login = lazy(() => import('./pages/Login'));
const Signup = lazy(() => import('./pages/Signup'));
const PostTask = lazy(() => import('./pages/PostTask'));
const BrowseTasks = lazy(() => import('./pages/BrowseTasks'));
const TaskDetail = lazy(() => import('./pages/TaskDetail'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Profile = lazy(() => import('./pages/Profile'));
const HelperProfile = lazy(() => import('./pages/HelperProfile'));
const Admin = lazy(() => import('./pages/Admin'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const NotFound = lazy(() => import('./pages/NotFound'));

const protect = (page) => <ProtectedRoute>{page}</ProtectedRoute>;

// Reset the error boundary when the user navigates to another page.
function Pages() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary key={pathname}>
      <Suspense fallback={<div className="loading-wrap">Loading…</div>}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/browse-tasks" element={<BrowseTasks />} />
          <Route path="/tasks/:taskId" element={<TaskDetail />} />
          <Route path="/helpers/:uid" element={<HelperProfile />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/post-task" element={protect(<PostTask />)} />
          <Route path="/dashboard" element={protect(<Dashboard />)} />
          <Route path="/admin" element={protect(<Admin />)} />
          <Route path="/profile" element={protect(<Profile />)} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default function App() {
  if (configError) {
    return (
      <div className="app-shell" style={{ maxWidth: 640 }}>
        <div className="form-error" role="alert">{configError}</div>
      </div>
    );
  }
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <Onboarding />
        <main>
          <Pages />
        </main>
        <Footer />
      </BrowserRouter>
    </AuthProvider>
  );
}
