// Distribb publishes articles here: POST https://animoplatform.net/api/distribb-webhook
//
// Environment variables (Netlify site settings, never in code):
//   DISTRIBB_WEBHOOK_TOKEN  required. The Access Token pasted into Distribb (at least 32 characters).
//   DISTRIBB_GITHUB_TOKEN   required for real articles. Fine-grained GitHub token for
//                           jmnich05/animoplatform-ai-deploy with Contents and Pull requests: read and write.
//   DISTRIBB_GITHUB_REPO    optional, default jmnich05/animoplatform-ai-deploy.
//   DISTRIBB_AUTO_MERGE     optional. "true" merges published articles straight away; by default
//                           they wait in a pull request for review.
//
// What happens to an article is in netlify/lib/distribb/publish.mjs.

import { createHash, timingSafeEqual } from 'node:crypto';
import { createGitHub, GitHubError } from '../lib/distribb/github.mjs';
import { handleDelivery } from '../lib/distribb/publish.mjs';

export const config = { path: '/api/distribb-webhook' };

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
});

const digest = (value) => createHash('sha256').update(String(value)).digest();

// Distribb sends the same token in three headers; any one matching is enough.
// Every candidate is compared, in constant time, so timing reveals nothing.
export function isAuthorized(headers, expected) {
  const want = digest(expected);
  const bearer = (headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const candidates = [bearer, headers.get('x-api-key') || '', headers.get('x-make-apikey') || ''];
  let ok = false;
  for (const candidate of candidates) {
    const match = candidate !== '' && timingSafeEqual(digest(candidate), want);
    ok = ok || match;
  }
  return ok;
}

export default async function distribbWebhook(req) {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'Use POST.' }, { Allow: 'POST' });

  const expected = process.env.DISTRIBB_WEBHOOK_TOKEN || '';
  if (expected.length < 32) {
    return json(500, { ok: false, error: 'The webhook token is not set up on animoplatform.net yet.' });
  }
  if (!isAuthorized(req.headers, expected)) return json(401, { ok: false, error: 'Unauthorized.' });

  let payload;
  try {
    payload = await req.json();
  } catch {
    return json(400, { ok: false, error: 'The body is not valid JSON.' });
  }

  try {
    const gh = process.env.DISTRIBB_GITHUB_TOKEN
      ? createGitHub({
        token: process.env.DISTRIBB_GITHUB_TOKEN,
        repo: process.env.DISTRIBB_GITHUB_REPO || 'jmnich05/animoplatform-ai-deploy',
      })
      : null;
    const result = await handleDelivery({
      payload,
      gh,
      idempotencyKey: req.headers.get('idempotency-key') || '',
      config: {
        baseBranch: 'main',
        branch: 'distribb/articles',
        siteUrl: 'https://animoplatform.net',
        autoMerge: process.env.DISTRIBB_AUTO_MERGE === 'true',
      },
    });
    return json(result.status, result.body);
  } catch (error) {
    console.error('Distribb webhook failed:', error);
    if (error instanceof GitHubError && (error.status === 409 || error.status === 422)) {
      return json(503, { ok: false, error: `Another update was saving at the same time. Please retry. (${error.message})` });
    }
    const status = error instanceof GitHubError ? 502 : 500;
    return json(status, { ok: false, error: `Saving failed: ${error.message}` });
  }
}
