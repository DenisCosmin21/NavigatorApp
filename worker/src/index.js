// Cloudflare Worker: POST /notify with "Authorization: Bearer <Firebase ID token>" and a JSON event.
// Secret SERVICE_ACCOUNT = the Firebase service-account JSON (wrangler secret put SERVICE_ACCOUNT).
// EMULATOR=1 (local tests only): local RTDB emulator, unsigned emulator tokens, nothing sent.
import {handleEvent} from './core.js';

const PROJECT = 'navigatorapp-eu-7c42-ff547';
const DB_URL = 'https://navigatorapp-eu-7c42-ff547-default-rtdb.europe-west1.firebasedatabase.app';
const EMU_DB = 'http://127.0.0.1:9000';
const EMU_NS = 'navigatorapp-eu-7c42-ff547-default-rtdb';
const JWKS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const SCOPES = [
  'https://www.googleapis.com/auth/firebase.database',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/firebase.messaging',
].join(' ');

const enc = new TextEncoder();
const b64url = bytes =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const json = (status, body) =>
  new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json'}});

let keys = {at: 0, list: []};
let access = {token: '', until: 0};

/** Verifies a Firebase Auth ID token and returns its uid, or null. */
export async function verifyIdToken(token, emulator) {
  const parts = (token || '').split('.');
  if (parts.length !== 3) return null;
  let header;
  let claims;
  try {
    header = JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
  } catch {
    return null;
  }
  const now = Date.now() / 1000;
  if (claims.aud !== PROJECT || claims.iss !== 'https://securetoken.google.com/' + PROJECT) return null;
  if (!(claims.exp > now) || !(claims.iat <= now + 300) || typeof claims.sub !== 'string' || !claims.sub) return null;
  if (emulator) return claims.sub;
  if (header.alg !== 'RS256') return null;
  if (Date.now() - keys.at > 3600 * 1000) {
    keys = {at: Date.now(), list: (await (await fetch(JWKS)).json()).keys || []};
  }
  const jwk = keys.list.find(k => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64url(parts[2]), enc.encode(parts[0] + '.' + parts[1]));
  return ok ? claims.sub : null;
}

/** OAuth access token for the service account (cached until shortly before it expires). */
async function accessToken(account) {
  if (access.token && Date.now() < access.until) return access.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(enc.encode(JSON.stringify({alg: 'RS256', typ: 'JWT'})));
  const body = b64url(enc.encode(JSON.stringify({
    iss: account.client_email, scope: SCOPES, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  })));
  const pem = account.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const key = await crypto.subtle.importKey(
    'pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)), {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['sign'],
  );
  const signature = b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(head + '.' + body)));
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {'content-type': 'application/x-www-form-urlencoded'},
    body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + body + '.' + signature,
  });
  const result = await response.json();
  if (!result.access_token) throw new Error('service account login failed');
  access = {token: result.access_token, until: Date.now() + (result.expires_in - 120) * 1000};
  return access.token;
}

function makeContext(env) {
  const emulator = env.EMULATOR === '1';
  const auth = async () => (emulator ? 'owner' : await accessToken(JSON.parse(env.SERVICE_ACCOUNT)));
  const url = path => (emulator ? `${EMU_DB}/${path}.json?ns=${EMU_NS}` : `${DB_URL}/${path}.json`);
  const call = async (method, path, value) => {
    const response = await fetch(url(path), {
      method,
      headers: {Authorization: 'Bearer ' + (await auth()), 'content-type': 'application/json'},
      body: value === undefined ? undefined : JSON.stringify(value),
    });
    if (!response.ok) throw new Error(`database ${method} ${response.status}`);
    return response.json();
  };
  return {
    get: path => call('GET', path),
    set: (path, value) => call('PUT', path, value),
    remove: path => call('DELETE', path),
    now: () => Date.now(),
    async send(token, note) {
      if (emulator) {
        console.log('push (emulator, not sent)', JSON.stringify(note));
        return 'ok';
      }
      const response = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
        method: 'POST',
        headers: {Authorization: 'Bearer ' + (await auth()), 'content-type': 'application/json'},
        body: JSON.stringify({
          message: {
            token,
            data: {kind: note.kind, title: note.title, body: note.body},
            android: {priority: 'HIGH', ttl: note.kind === 'sos' ? '3600s' : '900s'},
          },
        }),
      });
      if (response.ok) return 'ok';
      const text = await response.text();
      return response.status === 404 || text.includes('UNREGISTERED') ? 'gone' : 'error';
    },
  };
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (request.method !== 'POST' || path !== '/notify') return json(404, {error: 'not found'});
    const uid = await verifyIdToken((request.headers.get('authorization') || '').replace(/^Bearer /, ''), env.EMULATOR === '1');
    if (!uid) return json(401, {error: 'unauthorized'});
    let event;
    try {
      event = await request.json();
    } catch {
      return json(400, {error: 'bad json'});
    }
    try {
      const result = await handleEvent(uid, event, makeContext(env));
      return json(result.status, {sent: result.sent ?? 0});
    } catch (error) {
      console.error(error);
      return json(500, {error: 'failed'});
    }
  },
};
