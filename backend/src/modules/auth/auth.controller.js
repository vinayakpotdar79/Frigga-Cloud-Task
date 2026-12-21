import * as authService from './auth.service.js';

export async function register(req, res) {
  const { user, token } = await authService.register(req.valid.body);
  res.status(201).json({ user, token });
}

export async function login(req, res) {
  const { user, token } = await authService.login(req.valid.body);
  res.json({ user, token });
}

export function me(req, res) {
  res.json({ user: req.user });
}
