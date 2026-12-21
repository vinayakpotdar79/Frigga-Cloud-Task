import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Spinner from './Spinner.jsx';

// Pages inside this route need a logged-in user.
export default function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Checking session..." />;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}
