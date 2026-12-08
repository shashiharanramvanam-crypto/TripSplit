import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app.ts';
import type { TripBundle, TripInvitePreview } from '../../types/trip.ts';

async function withTestServer(
  fn: (baseUrl: string) => Promise<void>,
  options?: { authRateLimitMax?: number }
): Promise<void> {
  const { app, realtime } = createApp(options);
  const server = http.createServer(app);
  realtime.attach(server);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await fn(baseUrl);
  } finally {
    realtime.close();
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

test('GET /api/health returns ok with defensive security headers and no X-Powered-By', async () => {
  await withTestServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.ok(res.headers.get('permissions-policy'));

    const data = (await res.json()) as { ok: boolean; realtime: string };
    assert.equal(data.ok, true);
    assert.equal(data.realtime, 'websocket');
  });
});

test('Malformed JSON request returns clean 400 INVALID_JSON error', async () => {
  await withTestServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/demo/launch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(res.status, 400);
    const data = (await res.json()) as { code: string };
    assert.equal(data.code, 'INVALID_JSON');
  });
});

test('POST /api/demo/launch seeds RAJ-DEMO and enforces 409 optimistic locking on stale reorder', async () => {
  await withTestServer(async (baseUrl) => {
    const launchRes = await fetch(`${baseUrl}/api/demo/launch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reset: true }),
    });
    assert.equal(launchRes.status, 200);
    const { joinCode, bundle } = (await launchRes.json()) as {
      joinCode: string;
      bundle: TripBundle;
    };
    assert.equal(joinCode, 'RAJ-DEMO');
    assert.ok(bundle.stops.length >= 4);

    // Attempt reorder with intentionally stale expectedVersion
    const staleRes = await fetch(`${baseUrl}/api/trips/${bundle.trip.id}/stops/reorder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        expectedVersion: bundle.trip.routeVersion + 99,
        orderedStopIds: bundle.stops.map((s) => s.id),
      }),
    });
    assert.equal(staleRes.status, 409);
    const staleBody = (await staleRes.json()) as { code: string };
    assert.equal(staleBody.code, 'CONFLICT_ROUTE_VERSION');
  });
});

test('POST /api/trips + guest token supports expense creation and rejects invalid exact splits', async () => {
  await withTestServer(async (baseUrl) => {
    const createRes = await fetch(`${baseUrl}/api/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Integration Test Trip',
        origin: 'Jaipur',
        destination: 'Udaipur',
        originLat: 26.9124,
        originLng: 75.7873,
        destinationLat: 24.5854,
        destinationLng: 73.7125,
        startDate: '2026-08-01',
        endDate: '2026-08-05',
        baseCurrency: 'INR',
        adminName: 'Aarav',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      bundle: TripBundle;
      adminMember: { id: string };
      guestToken?: string;
    };
    assert.ok(created.guestToken);

    // Invalid exact split (shares do not sum to amountMinor)
    const badSplitRes = await fetch(`${baseUrl}/api/trips/${created.bundle.trip.id}/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Guest-Token': created.guestToken!,
      },
      body: JSON.stringify({
        title: 'Bad Split Lunch',
        amountMinor: 10000,
        category: 'food',
        expenseDate: '2026-08-02T12:00:00.000Z',
        paidByMemberId: created.adminMember.id,
        splitType: 'exact',
        isFixedUpfront: false,
        createdByMemberId: created.adminMember.id,
        splits: [{ memberId: created.adminMember.id, shareMinor: 5000, isAdminOverride: false }],
      }),
    });
    assert.equal(badSplitRes.status, 400);

    // Valid expense succeeds
    const goodRes = await fetch(`${baseUrl}/api/trips/${created.bundle.trip.id}/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Guest-Token': created.guestToken!,
      },
      body: JSON.stringify({
        title: 'Valid Fuel',
        amountMinor: 10000,
        category: 'transport',
        expenseDate: '2026-08-02T12:00:00.000Z',
        paidByMemberId: created.adminMember.id,
        splitType: 'equal',
        isFixedUpfront: false,
        createdByMemberId: created.adminMember.id,
        splits: [{ memberId: created.adminMember.id, shareMinor: 10000, isAdminOverride: false }],
      }),
    });
    assert.equal(goodRes.status, 201);
    const updated = (await goodRes.json()) as TripBundle;
    assert.equal(updated.expenses.length, 1);
    assert.equal(updated.expenses[0].title, 'Valid Fuel');
  });
});

test('Auth endpoints enforce rate limiting with 429 and Retry-After header', async () => {
  await withTestServer(
    async (baseUrl) => {
      for (let i = 0; i < 3; i++) {
        const res = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'nobody@example.com', password: 'wrongpassword' }),
        });
        assert.notEqual(res.status, 429);
      }

      const blocked = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'wrongpassword' }),
      });
      assert.equal(blocked.status, 429);
      assert.ok(blocked.headers.get('retry-after'));
      const body = (await blocked.json()) as { code: string };
      assert.equal(body.code, 'RATE_LIMITED');
    },
    { authRateLimitMax: 3 }
  );
});

test('GET /api/trips/:joinCode returns 404 for unknown codes and /api/auth/me requires Bearer token', async () => {
  await withTestServer(async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/api/trips/NO-SUCH-CODE`);
    assert.equal(missing.status, 404);

    const unauth = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauth.status, 401);

    const previewCheck = (await missing.json()) as Partial<TripInvitePreview> & { code: string };
    assert.equal(previewCheck.code, 'TRIP_NOT_FOUND');
  });
});
