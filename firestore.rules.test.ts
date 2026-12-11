/**
 * Phase 0 Security Specification Test Suite — SIM-SETDIR RSUD
 * Verifies all "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 *
 * Run against Firebase Emulator Suite when testing locally:
 *   firebase emulators:exec "npx tsx firestore.rules.test.ts"
 */

export interface AdversarialTestCase {
  id: string;
  name: string;
  actor: {
    uid: string;
    email?: string;
    email_verified?: boolean;
    roleInDb?: string;
  };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialTestCase[] = [
  {
    id: 'P01',
    name: 'Email Spoofing Attack (unverified admin email)',
    actor: {
      uid: 'spoof-uid',
      email: 'chandramuhammadk@gmail.com',
      email_verified: false,
    },
    operation: 'create',
    path: '/users/spoof-uid',
    payload: {
      uid: 'spoof-uid',
      username: 'spoof',
      email: 'chandramuhammadk@gmail.com',
      namaLengkap: 'Attacker',
      jabatan: 'Fake Admin',
      role: 'SUPER_ADMIN',
      unitScope: 'ALL',
      bidangScope: 'ALL',
      seksiScope: 'ALL',
      active: true,
      createdAtLabel: '10/12/2026',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'P02',
    name: 'Self-Assigned Privilege Escalation',
    actor: { uid: 'unit-igd-uid', roleInDb: 'UNIT' },
    operation: 'update',
    path: '/users/unit-igd-uid',
    payload: { role: 'SUPER_ADMIN' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'P03',
    name: 'PII Cross-User Snooping',
    actor: { uid: 'unit-igd-uid', roleInDb: 'UNIT' },
    operation: 'get',
    path: '/users/direktur-uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'P04',
    name: 'Shadow Field Injection on Request Create',
    actor: { uid: 'unit-igd-uid', roleInDb: 'UNIT' },
    operation: 'create',
    path: '/requests/RSUD-26-999',
    payload: {
      id: 'RSUD-26-999',
      ownerId: 'unit-igd-uid',
      ghostField: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'P05',
    name: 'Identity Spoofing via Foreign ownerId',
    actor: { uid: 'unit-igd-uid', roleInDb: 'UNIT' },
    operation: 'create',
    path: '/requests/RSUD-26-998',
    payload: {
      id: 'RSUD-26-998',
      ownerId: 'direktur-uid',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'P06',
    name: 'Client Timestamp Forgery',
    actor: { uid: 'unit-igd-uid', roleInDb: 'UNIT' },
    operation: 'create',
    path: '/requests/RSUD-26-997',
    payload: {
      id: 'RSUD-26-997',
      ownerId: 'unit-igd-uid',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'P07',
    name: 'Cross-Unit Request Read Violation',
    actor: { uid: 'unit-igd-uid', roleInDb: 'UNIT' },
    operation: 'get',
    path: '/requests/RSUD-26-FARMASI',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'P08',
    name: 'Role Boundary Violation (Kasi editing Director Disposition)',
    actor: { uid: 'kasi-yanmed-uid', roleInDb: 'KASI' },
    operation: 'update',
    path: '/requests/RSUD-26-001',
    payload: {
      disposisiDirektur: 'Disetujui sepihak',
      keputusanDirektur: 'Disetujui',
      stage: 'DISPOSISI_DIREKTUR',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'P09',
    name: 'Terminal State Tampering on SELESAI Ticket',
    actor: { uid: 'kabid-yankes-uid', roleInDb: 'KABID' },
    operation: 'update',
    path: '/requests/RSUD-26-DONE',
    payload: {
      masukanKabid: 'Mengubah tiket selesai',
      stage: 'VALIDASI_KABID',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'P10',
    name: 'Resource Poisoning (Oversized ID / String Payload)',
    actor: { uid: 'unit-igd-uid', roleInDb: 'UNIT' },
    operation: 'create',
    path: `/requests/${'bad$id'.repeat(30)}`,
    payload: {
      kendala: 'X'.repeat(5000),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'P11',
    name: 'Restricted Archive Access by Non-Executive',
    actor: { uid: 'kasi-yanmed-uid', roleInDb: 'KASI' },
    operation: 'get',
    path: '/archives/ARS-TERBATAS-DIREKSI',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'P12',
    name: 'Immutable Audit Log Update / Delete Attempt',
    actor: { uid: 'kasi-yanmed-uid', roleInDb: 'KASI' },
    operation: 'delete',
    path: '/requests/RSUD-26-001/auditLogs/LOG-001',
    expected: 'PERMISSION_DENIED',
  },
];
