import { beforeEach, afterEach } from 'vitest';
import * as mockSeedData from './fixtures/mock-data';
import { getDatabase, saveDatabase, resetDatabase } from '@/lib/db';

(globalThis as { __STUDYSPACE_TEST_SEED__?: typeof mockSeedData }).__STUDYSPACE_TEST_SEED__ =
  mockSeedData;
import { POST as admissionsPostHandler } from '@/app/api/admissions/route';
import { GET as attendanceGetHandler } from '@/app/api/attendance/route';
import { POST as checkInPostHandler } from '@/app/api/attendance/check-in/route';
import { POST as checkOutPostHandler } from '@/app/api/attendance/check-out/route';
import { GET as qrTokenGetHandler } from '@/app/api/attendance/qr-token/route';
import { POST as qrScanPostHandler } from '@/app/api/attendance/qr-scan/route';
import {
  GET as dailyClosingGetHandler,
  POST as dailyClosingPostHandler,
} from '@/app/api/daily-closing/route';
import {
  GET as paymentsGetHandler,
  POST as paymentsPostHandler,
} from '@/app/api/payments/route';
import { POST as refundPostHandler } from '@/app/api/payments/refund/route';
import { GET as paymentsExportGetHandler } from '@/app/api/reports/payments/export/route';
import { GET as attendanceExportGetHandler } from '@/app/api/reports/attendance/export/route';
import { GET as studentsExportGetHandler } from '@/app/api/reports/students/export/route';
import { POST as seatReassignPostHandler } from '@/app/api/seats/reassign/route';
import { POST as seatMaintenancePostHandler } from '@/app/api/seats/maintenance/route';
import { GET as dashboardGetHandler } from '@/app/api/dashboard/route';
import { POST as dashboardPreferencesPostHandler } from '@/app/api/dashboard/preferences/route';
import { POST as dashboardFocusEventPostHandler } from '@/app/api/dashboard/focus-event/route';
import {
  GET as subscriptionGetHandler,
  PATCH as subscriptionPatchHandler,
} from '@/app/api/subscription/route';

// Intercept relative fetch calls for Next.js Route Handlers in jsdom test environment
const originalFetch = global.fetch;

global.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const urlStr = typeof input === 'string' ? input : input.toString();
  const urlPath = urlStr.startsWith('http://localhost:3000')
    ? urlStr.replace('http://localhost:3000', '')
    : urlStr;
  const basePath = urlPath.split('?')[0];
  const method = (init?.method || 'GET').toUpperCase();

  if (basePath === '/api/data' || basePath.endsWith('/api/data')) {
    if (method === 'GET') {
      const data = await getDatabase();
      return new Response(JSON.stringify({ success: true, data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (method === 'POST') {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
      await saveDatabase(body);
      const data = await getDatabase();
      return new Response(JSON.stringify({ success: true, data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  if (basePath === '/api/reset' || basePath.endsWith('/api/reset')) {
    const data = await resetDatabase();
    return new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (basePath.startsWith('/api/')) {
    const fullUrl = `http://localhost:3000${urlPath}`;
    const req = new Request(fullUrl, init);

    if (basePath === '/api/admissions' && method === 'POST') {
      return admissionsPostHandler(req);
    }
    if (basePath === '/api/attendance' && method === 'GET') {
      return attendanceGetHandler(req);
    }
    if (basePath === '/api/attendance/check-in' && method === 'POST') {
      return checkInPostHandler(req);
    }
    if (basePath === '/api/attendance/check-out' && method === 'POST') {
      return checkOutPostHandler(req);
    }
    if (basePath === '/api/attendance/qr-token' && method === 'GET') {
      return qrTokenGetHandler(req);
    }
    if (basePath === '/api/attendance/qr-scan' && method === 'POST') {
      return qrScanPostHandler(req);
    }
    if (basePath === '/api/daily-closing') {
      if (method === 'GET') return dailyClosingGetHandler(req);
      if (method === 'POST') return dailyClosingPostHandler(req);
    }
    if (basePath === '/api/payments') {
      if (method === 'GET') return paymentsGetHandler(req);
      if (method === 'POST') return paymentsPostHandler(req);
    }
    if (basePath === '/api/payments/refund' && method === 'POST') {
      return refundPostHandler(req);
    }
    if (basePath === '/api/reports/payments/export' && method === 'GET') {
      return paymentsExportGetHandler(req);
    }
    if (basePath === '/api/reports/attendance/export' && method === 'GET') {
      return attendanceExportGetHandler(req);
    }
    if (basePath === '/api/reports/students/export' && method === 'GET') {
      return studentsExportGetHandler(req);
    }
    if (basePath === '/api/seats/reassign' && method === 'POST') {
      return seatReassignPostHandler(req);
    }
    if (basePath === '/api/seats/maintenance' && method === 'POST') {
      return seatMaintenancePostHandler(req);
    }
    if (basePath === '/api/dashboard' && method === 'GET') {
      return dashboardGetHandler(req);
    }
    if (basePath === '/api/dashboard/preferences' && method === 'POST') {
      return dashboardPreferencesPostHandler(req);
    }
    if (basePath === '/api/dashboard/focus-event' && method === 'POST') {
      return dashboardFocusEventPostHandler(req);
    }
    if (basePath === '/api/subscription') {
      if (method === 'GET') return subscriptionGetHandler(req);
      if (method === 'PATCH') return subscriptionPatchHandler(req);
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return originalFetch(input, init);
};

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});
