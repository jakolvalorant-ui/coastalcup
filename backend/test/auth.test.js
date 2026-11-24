import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import bcrypt from 'bcryptjs';

const backendDir = fileURLToPath(new URL('../', import.meta.url));

async function getFreePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  return port;
}

async function waitForServer(process, url, output) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (process.exitCode !== null) throw new Error(`Backend exited before startup:\n${output()}`);
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error(`Backend did not start:\n${output()}`);
}

async function request(baseUrl, route, body, token, method = 'POST') {
  const response = await fetch(`${baseUrl}${route}`, {
    method: body === undefined ? 'GET' : method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { response, data: await response.json() };
}

test('registration, case-insensitive login, and verified credential updates', async (t) => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'coastal-cup-auth-'));
  const dataFile = path.join(tempDir, 'store.json');
  await writeFile(
    dataFile,
    JSON.stringify({
      users: [
        {
          id: 'legacy-user',
          email: 'Legacy@Example.com',
          username: 'legacy-user',
          password_hash: await bcrypt.hash('legacy-password', 12),
          role: 'cashier',
          is_active: true,
        },
      ],
      audit_logs: [],
      activity_logs: [],
    })
  );
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}/api`;
  const output = [];
  const backend = spawn(process.execPath, ['src/index.js'], {
    cwd: backendDir,
    env: {
      ...process.env,
      LOCAL_DB_FILE: dataFile,
      PORT: String(port),
      JWT_SECRET: 'test-only-auth-secret',
      NODE_ENV: 'development',
      SMTP_HOST: '',
      SMTP_USER: '',
      SMTP_PASS: '',
      SUPABASE_URL: '',
      SUPABASE_SERVICE_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  backend.stdout.setEncoding('utf8').on('data', (data) => output.push(data));
  backend.stderr.setEncoding('utf8').on('data', (data) => output.push(data));

  t.after(async () => {
    if (backend.exitCode === null && backend.signalCode === null) {
      const exited = once(backend, 'exit');
      backend.kill();
      await exited;
    }
    await rm(tempDir, { recursive: true, force: true });
  });

  await waitForServer(backend, `${baseUrl}/health`, () => output.join(''));

  const adminLogin = await request(baseUrl, '/auth/login', {
    email: '  ADMIN@COASTALCUP.COM ',
    password: 'admin123',
  });
  assert.equal(adminLogin.response.status, 200);
  assert.equal(adminLogin.data.user.email, 'admin@coastalcup.com');

  const selfPasswordWithoutVerification = await request(
    baseUrl,
    `/users/${adminLogin.data.user.id}`,
    { password: 'new-admin-password' },
    adminLogin.data.token,
    'PUT'
  );
  assert.equal(selfPasswordWithoutVerification.response.status, 400);

  const legacyCaseLogin = await request(baseUrl, '/auth/login', {
    email: ' legacy@example.COM ',
    password: 'legacy-password',
  });
  assert.equal(legacyCaseLogin.response.status, 200);

  const registration = await request(
    baseUrl,
    '/auth/register',
    {
      email: '  Cashier@Example.com ',
      username: 'test-cashier',
      password: 'cashier-password',
      role: 'cashier',
    },
    adminLogin.data.token
  );
  assert.equal(registration.response.status, 201);
  assert.equal(registration.data.email, 'cashier@example.com');
  assert.equal('password_hash' in registration.data, false);

  const duplicateRegistration = await request(
    baseUrl,
    '/auth/register',
    {
      email: 'CASHIER@example.COM',
      username: 'another-cashier',
      password: 'another-password',
      role: 'cashier',
    },
    adminLogin.data.token
  );
  assert.equal(duplicateRegistration.response.status, 409);

  const cashierLogin = await request(baseUrl, '/auth/login', {
    email: '  CASHIER@EXAMPLE.COM ',
    password: 'cashier-password',
  });
  assert.equal(cashierLogin.response.status, 200);

  const incorrectPassword = await request(baseUrl, '/auth/login', {
    email: 'cashier@example.com',
    password: 'wrong-password',
  });
  assert.equal(incorrectPassword.response.status, 401);
  assert.equal(incorrectPassword.data.error, 'Incorrect email or password');

  const invalidEmail = await request(baseUrl, '/auth/login', {
    email: 'not-an-email',
    password: 'cashier-password',
  });
  assert.equal(invalidEmail.response.status, 400);
  assert.equal(invalidEmail.data.error, 'Enter a valid email address');

  const missingCurrentPassword = await request(
    baseUrl,
    '/auth/profile',
    { email: 'new@example.com' },
    cashierLogin.data.token,
    'PUT'
  );
  assert.equal(missingCurrentPassword.response.status, 400);

  const incorrectCurrentPassword = await request(
    baseUrl,
    '/auth/profile',
    {
      email: ' New@Example.com ',
      currentPassword: 'wrong-password',
      newPassword: 'new-cashier-password',
    },
    cashierLogin.data.token,
    'PUT'
  );
  assert.equal(incorrectCurrentPassword.response.status, 403);

  const updatedProfile = await request(
    baseUrl,
    '/auth/profile',
    {
      email: ' New@Example.com ',
      currentPassword: 'cashier-password',
      newPassword: 'new-cashier-password',
    },
    cashierLogin.data.token,
    'PUT'
  );
  assert.equal(updatedProfile.response.status, 200);
  assert.equal(updatedProfile.data.email, 'new@example.com');
  assert.equal('password_hash' in updatedProfile.data, false);

  const oldCredentials = await request(baseUrl, '/auth/login', {
    email: 'cashier@example.com',
    password: 'cashier-password',
  });
  assert.equal(oldCredentials.response.status, 401);

  const updatedCredentials = await request(baseUrl, '/auth/login', {
    email: '  NEW@EXAMPLE.COM ',
    password: 'new-cashier-password',
  });
  assert.equal(updatedCredentials.response.status, 200);

  const store = JSON.parse(await readFile(dataFile, 'utf8'));
  const savedUser = store.users.find((user) => user.email === 'new@example.com');
  assert.ok(savedUser);
  assert.notEqual(savedUser.password_hash, 'new-cashier-password');
  assert.equal(await bcrypt.compare('new-cashier-password', savedUser.password_hash), true);

  const forgotPassword = await request(baseUrl, '/auth/forgot-password', {
    email: ' NEW@EXAMPLE.COM ',
  });
  assert.equal(forgotPassword.response.status, 200, JSON.stringify(forgotPassword.data));
  assert.ok(forgotPassword.data.dev_reset_token);

  const resetPassword = await request(baseUrl, '/auth/reset-password', {
    token: forgotPassword.data.dev_reset_token,
    password: 'reset-cashier-password',
  });
  assert.equal(resetPassword.response.status, 200);

  const resetLogin = await request(baseUrl, '/auth/login', {
    email: 'new@example.com',
    password: 'reset-cashier-password',
  });
  assert.equal(resetLogin.response.status, 200);

  const adminPasswordUpdate = await request(
    baseUrl,
    `/users/${adminLogin.data.user.id}`,
    { currentPassword: 'admin123', password: 'new-admin-password' },
    adminLogin.data.token,
    'PUT'
  );
  assert.equal(adminPasswordUpdate.response.status, 200);
  const updatedAdminLogin = await request(baseUrl, '/auth/login', {
    email: 'admin@coastalcup.com',
    password: 'new-admin-password',
  });
  assert.equal(updatedAdminLogin.response.status, 200);
});
