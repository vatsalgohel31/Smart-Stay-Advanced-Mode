import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canFlatVoteInPoll,
  canTransitionVisitorStatus,
  computeAdminDashboardStats,
  computeExpiryIso,
  computePollResults,
  filterVisitorLog,
  generateSixDigitCode,
  isValidPhone,
  isValidSixDigitCode,
  normalizeFlatNumber,
  validatePreapprovalCode,
  type ComplaintRecord,
  type PollRecord,
  type VisitorRecord,
} from './gateRules';

function makeVisitor(overrides: Partial<VisitorRecord> = {}): VisitorRecord {
  return {
    id: 'vis-1',
    guestName: 'Meera Nair',
    guestPhone: '9845012345',
    flatId: 'flat-a101',
    flatNumber: 'A-101',
    purpose: 'Family visit',
    entryType: 'code',
    preapprovalCode: '482910',
    codeExpiresAt: new Date('2026-11-30T10:00:00Z').toISOString(),
    codeUsedAt: null,
    status: 'approved',
    createdBy: 'res-1',
    approvedBy: 'res-1',
    enteredAt: null,
    exitedAt: null,
    createdAt: new Date('2026-11-29T10:00:00Z').toISOString(),
    ...overrides,
  };
}

test('flat normalization, phone & 6-digit code validation', () => {
  assert.equal(normalizeFlatNumber(' b - 201 '), 'B-201');
  assert.equal(isValidPhone('+91 98765 43210'), true);
  assert.equal(isValidPhone('12345'), false);
  assert.equal(isValidSixDigitCode('482910'), true);
  assert.equal(isValidSixDigitCode('48291'), false);
  const code = generateSixDigitCode(new Set(['123456']));
  assert.equal(isValidSixDigitCode(code), true);
  assert.notEqual(code, '123456');
});

test('validatePreapprovalCode enforces single-use and 24h expiry', () => {
  const now = new Date('2026-11-29T12:00:00Z');
  const valid = makeVisitor({
    codeExpiresAt: computeExpiryIso(new Date('2026-11-29T10:00:00Z'), 24),
  });
  assert.equal(validatePreapprovalCode([valid], '482910', now).ok, true);

  const used = makeVisitor({ codeUsedAt: '2026-11-29T11:00:00Z', status: 'inside' });
  assert.equal(validatePreapprovalCode([used], '482910', now).ok, false);

  const expired = makeVisitor({ codeExpiresAt: '2026-11-29T11:59:00Z' });
  assert.equal(validatePreapprovalCode([expired], '482910', now).ok, false);
});

test('visitor entry requires resident approval before guard marks inside', () => {
  assert.equal(canTransitionVisitorStatus('pending', 'inside').allowed, false);
  assert.equal(canTransitionVisitorStatus('denied', 'inside').allowed, false);
  assert.equal(canTransitionVisitorStatus('pending', 'approved').allowed, true);
  assert.equal(canTransitionVisitorStatus('approved', 'inside').allowed, true);
  assert.equal(canTransitionVisitorStatus('inside', 'exited').allowed, true);
});

test('poll voting enforces 1 vote per flat and tallies percentages', () => {
  const poll: PollRecord = {
    id: 'poll-1',
    question: 'Install EV chargers?',
    isClosed: false,
    createdBy: 'admin-1',
    createdAt: '2026-11-29T08:00:00Z',
    closedAt: null,
    options: [
      { id: 'opt-1', pollId: 'poll-1', label: 'Yes', sortOrder: 0 },
      { id: 'opt-2', pollId: 'poll-1', label: 'No', sortOrder: 1 },
    ],
    votes: [
      {
        id: 'v1',
        pollId: 'poll-1',
        optionId: 'opt-1',
        flatId: 'flat-a101',
        voterId: 'res-1',
        createdAt: '2026-11-29T09:00:00Z',
      },
    ],
  };

  assert.equal(canFlatVoteInPoll(poll, 'flat-a101').allowed, false);
  assert.equal(canFlatVoteInPoll(poll, 'flat-b201').allowed, true);

  const tally = computePollResults(poll, 'flat-a101');
  assert.equal(tally.totalVotes, 1);
  assert.equal(tally.options[0].percentage, 100);
});

test('admin dashboard stats, charts, and visitor log filter', () => {
  const ref = new Date(2026, 10, 29, 12, 0, 0);
  const today = new Date(2026, 10, 29, 9, 0, 0).toISOString();
  const yesterday = new Date(2026, 10, 28, 15, 0, 0).toISOString();

  const visitors: VisitorRecord[] = [
    makeVisitor({ id: '1', flatNumber: 'A-101', status: 'inside', createdAt: today }),
    makeVisitor({ id: '2', flatNumber: 'B-201', status: 'pending', createdAt: today }),
    makeVisitor({ id: '3', flatNumber: 'A-101', status: 'exited', createdAt: yesterday }),
  ];

  const complaints: ComplaintRecord[] = [
    {
      id: 'c1',
      flatId: 'flat-a101',
      flatNumber: 'A-101',
      residentId: 'res-1',
      residentName: 'Ananya',
      category: 'water',
      title: 'Leakage',
      description: 'Pipe leak',
      status: 'open',
      resolvedAt: null,
      createdAt: today,
    },
  ];

  const stats = computeAdminDashboardStats(visitors, complaints, ref);
  assert.equal(stats.visitorsToday, 2);
  assert.equal(stats.currentlyInside, 1);
  assert.equal(stats.pendingApproval, 1);
  assert.equal(stats.complaintsOpen, 1);
  assert.equal(stats.visitorsPerDay.length, 7);
  assert.equal(stats.complaintsByCategory.find((c) => c.category === 'Water')?.count, 1);

  const filtered = filterVisitorLog(visitors, { flatNumber: 'a-101', date: '2026-11-29' });
  assert.equal(filtered.length, 1);
});
