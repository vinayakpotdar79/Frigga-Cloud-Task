import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="page-title">
      <h1>Page not found</h1>
      <p>
        The page you asked for does not exist. <Link to="/projects">Go to your projects</Link>.
      </p>
    </div>
  );
}
