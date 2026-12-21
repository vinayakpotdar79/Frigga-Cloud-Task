import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Logo from './Logo.jsx';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          <Logo />
          <span>BuildPulse</span>
        </Link>
        {user && (
          <nav className="topbar-right" aria-label="Account">
            <Link to="/projects" className="topbar-link">
              Projects
            </Link>
            <span className="topbar-user">{user.name}</span>
            <button className="btn btn-quiet" onClick={handleLogout}>
              Log out
            </button>
          </nav>
        )}
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
