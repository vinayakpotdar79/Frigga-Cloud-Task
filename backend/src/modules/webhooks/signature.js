import crypto from 'node:crypto';

// GitHub signs the raw request body: header "X-Hub-Signature-256: sha256=<hex hmac>".
export function computeSignature(rawBody, secret) {
  return 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function verifySignature(rawBody, header, secret) {
  if (!rawBody || !header || !secret) return false;

  const expected = Buffer.from(computeSignature(rawBody, secret));
  const received = Buffer.from(String(header));

  // timingSafeEqual throws on different lengths, so check first.
  if (expected.length !== received.length) return false;
  // Constant-time compare, so an attacker cannot guess the signature byte by byte.
  return crypto.timingSafeEqual(expected, received);
}
