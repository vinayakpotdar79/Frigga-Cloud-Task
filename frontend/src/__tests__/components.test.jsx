import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import FlakyTable from '../components/FlakyTable.jsx';
import LoginPage from '../pages/LoginPage.jsx';

// The mocked login is a plain wrapper so a test can swap in a rejecting implementation.
// (vi.fn() spies that return rejected promises are reported as unhandled by this Vitest version.)
const login = vi.fn();
let loginImpl = (...args) => login(...args);
vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => ({ user: null, login: (...args) => loginImpl(...args) }),
}));

describe('StatCard / StatusBadge', () => {
  it('renders label, value and hint', () => {
    render(<StatCard label="Success rate" value="85%" hint="last 30 days" />);
    expect(screen.getByText('Success rate')).toBeInTheDocument();
    expect(screen.getByText('85%')).toBeInTheDocument();
    expect(screen.getByText('last 30 days')).toBeInTheDocument();
  });

  it('renders a readable status label', () => {
    render(<StatusBadge status="failure" />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });
});

describe('FlakyTable', () => {
  it('shows an empty message when nothing is flaky', () => {
    render(<FlakyTable flaky={[]} />);
    expect(screen.getByText(/No flaky workflows/)).toBeInTheDocument();
  });

  it('lists flaky workflows with their rate', () => {
    render(
      <FlakyTable
        flaky={[
          {
            workflow: 'Integration Tests',
            flakyCommits: 3,
            totalCommits: 10,
            flakyRate: 30,
            exampleCommits: ['abcdef1234567'],
            lastSeenAt: new Date().toISOString(),
          },
        ]}
      />
    );
    expect(screen.getByText('Integration Tests')).toBeInTheDocument();
    expect(screen.getByText('30%')).toBeInTheDocument();
    expect(screen.getByText('abcdef1')).toBeInTheDocument();
  });
});

describe('LoginPage', () => {
  beforeEach(() => {
    login.mockReset();
    loginImpl = (...args) => login(...args);
  });

  it('submits the entered credentials', async () => {
    login.mockResolvedValue();
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() =>
      expect(login).toHaveBeenCalledWith({ email: 'a@b.com', password: 'Password123' })
    );
  });

  it('shows the API error message when login fails', async () => {
    const apiError = Object.assign(new Error('Request failed'), { response: { data: { error: { message: 'Invalid email or password' } } } });
    loginImpl = () => Promise.reject(apiError);
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Invalid email or password');
  });
});
