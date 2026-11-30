// Gera o par de chaves VAPID para as notificações. Rode: npm run chaves
const { subtle } = globalThis.crypto;
const k = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
const jwk = await subtle.exportKey('jwk', k.privateKey);
const raw = new Uint8Array(await subtle.exportKey('raw', k.publicKey));
const b64u = (b) => Buffer.from(b).toString('base64url');
console.log('\nChave PÚBLICA (cole em wrangler.toml → VAPID_PUBLIC_KEY):\n' + b64u(raw));
console.log('\nChave PRIVADA (use em: npx wrangler secret put VAPID_PRIVATE_KEY):\n' + jwk.d + '\n');
