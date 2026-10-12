import { constants, createDecipheriv, privateDecrypt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { NextFunction, Request, Response } from 'express';

const privateKey = readFileSync(new URL('../../keys/mock-private.pem', import.meta.url), 'utf8');

export const mockPublicKey = readFileSync(new URL('../../keys/mock-public.txt', import.meta.url), 'utf8').trim();

interface Envelope {
  encryptedKey: string;
  iv: string;
  encrypted: string;
}

function isEnvelope(body: unknown): body is Envelope {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  return typeof b.encryptedKey === 'string' && typeof b.iv === 'string' && typeof b.encrypted === 'string';
}

export function decryptEnvelope(body: Envelope): unknown {
  const aesKey = privateDecrypt(
    { key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    Buffer.from(body.encryptedKey, 'base64'),
  );
  const decipher = createDecipheriv('aes-256-cbc', aesKey, Buffer.from(body.iv, 'base64'));
  const plain = Buffer.concat([decipher.update(Buffer.from(body.encrypted, 'base64')), decipher.final()]);
  return JSON.parse(plain.toString('utf8'));
}

export function envelopeMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!isEnvelope(req.body)) return next();
  try {
    req.body = decryptEnvelope(req.body);
    next();
  } catch {
    res.locals.mockError =
      'Could not decrypt the request body. Start the app with PAYLOAD_ENC_KEY set to the mock public key (see README).';
    res.status(400).json({ message: 'Invalid hybrid encrypted request body' });
  }
}
