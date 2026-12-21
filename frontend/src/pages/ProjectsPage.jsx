import { useState } from 'react';
import { projectsApi } from '../api/index.js';
import { getErrorMessage } from '../api/client.js';
import useFetch from '../hooks/useFetch.js';
import Spinner from '../components/Spinner.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import ProjectRow from '../components/ProjectRow.jsx';

export default function ProjectsPage() {
  const { data: projects, loading, error, reload } = useFetch(() => projectsApi.list(), []);
  const [form, setForm] = useState({ name: '', repoFullName: '' });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onCreate = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await projectsApi.create(form);
      setForm({ name: '', repoFullName: '' });
      reload();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = async (project) => {
    if (!window.confirm(`Delete "${project.name}" and all its stored runs? This cannot be undone.`)) return;
    try {
      await projectsApi.remove(project._id);
      reload();
    } catch (err) {
      setFormError(getErrorMessage(err));
    }
  };

  return (
    <>
      <div className="page-title">
        <h1>Projects</h1>
        <p>Each project is one GitHub repository. Open it to see its pipeline health.</p>
      </div>

      <section className="sheet">
        <ErrorMessage message={error} onRetry={reload} />
        {loading && !projects && <Spinner />}
        {projects && projects.length === 0 && (
          <p className="empty">You are not tracking any repository yet. Add one below.</p>
        )}
        {projects && projects.length > 0 && (
          <ul className="project-list">
            {projects.map((p) => (
              <ProjectRow key={p._id} project={p} onDelete={onDelete} />
            ))}
          </ul>
        )}
      </section>

      <section className="sheet">
        <h2 className="sheet-title">Track a repository</h2>
        <ErrorMessage message={formError} />
        <form className="form-inline" onSubmit={onCreate}>
          <div>
            <label htmlFor="name">Project name</label>
            <input id="name" name="name" required minLength={2} placeholder="Storefront" value={form.name} onChange={onChange} />
          </div>
          <div>
            <label htmlFor="repoFullName">GitHub repository</label>
            <input
              id="repoFullName"
              name="repoFullName"
              placeholder="owner/repo"
              required
              value={form.repoFullName}
              onChange={onChange}
            />
          </div>
          <button className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Adding...' : 'Add project'}
          </button>
        </form>
      </section>
    </>
  );
}
