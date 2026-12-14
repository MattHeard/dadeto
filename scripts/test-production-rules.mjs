import assert from 'node:assert/strict';

const project = 'demo-dadeto';
const host = process.env.FIRESTORE_EMULATOR_HOST;
assert.equal(host, '127.0.0.1:8080');
const root = 'http://' + host + '/v1/projects/' + project + '/databases/(default)/documents/';
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const token = encode({ alg: 'none', typ: 'JWT' }) + '.' + encode({
  aud: project, iss: 'https://securetoken.google.com/' + project,
  sub: 'test-user', user_id: 'test-user', auth_time: now, iat: now,
  exp: now + 3600, firebase: { sign_in_provider: 'password', identities: {} },
}) + '.';

async function request(path, auth, method = 'GET') {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) headers.Authorization = 'Bearer ' + auth;
  const response = await fetch(root + path, {
    method, headers, redirect: 'error',
    body: method === 'PATCH' ? JSON.stringify({ fields: { enabled: { booleanValue: true } } }) : undefined,
  });
  return response.status;
}

for (const path of ['billing-controls/purchases', 'billing-purchases/example',
  'stories/example', 'stories/example/pages/child', 'users/test-user']) {
  assert.equal(await request(path, 'owner', 'PATCH'), 200);
  for (const auth of [null, token]) {
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      assert.equal(await request(path, auth, method), 403, method + ' ' + path);
    }
    assert.equal(await request(path + '-new', auth, 'PATCH'), 403);
  }
  assert.equal(await request(path, 'owner'), 200);
}
console.log('Emulator denied anonymous and signed-in reads, creates, updates and deletes.');
