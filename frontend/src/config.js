// Demo account shown on the login page so reviewers can try the app immediately.
// It is created by `npm run seed` in the backend. Override via VITE_DEMO_* if you change the seed.
export const DEMO_ACCOUNT = {
  enabled: import.meta.env.VITE_SHOW_DEMO !== 'false',
  email: import.meta.env.VITE_DEMO_EMAIL || 'demo@buildpulse.dev',
  password: import.meta.env.VITE_DEMO_PASSWORD || 'Demo@1234',
};
