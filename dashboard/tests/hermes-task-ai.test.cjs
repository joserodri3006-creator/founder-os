const test = require('node:test');
const assert = require('node:assert/strict');

const {
  MAX_ATTEMPTS,
  hasReviewMarker,
  isTaskDue,
  shouldProcessTask,
  sortCandidates,
  nextStepStatusAfterFailure,
  executeBoundedInternalAction,
} = require('../lib/hermes-task-ai-core.js');

test('Hermes excludes done and review-paused tasks but accepts enabled open tasks', () => {
  assert.equal(shouldProcessTask({ ai_enabled: true, status: 'open', title: 'Aufgabe' }), true);
  assert.equal(shouldProcessTask({ ai_enabled: true, status: 'done', title: 'Aufgabe' }), false);
  assert.equal(shouldProcessTask({ ai_enabled: true, status: 'in_progress', title: '[Review] Aufgabe' }), false);
  assert.equal(hasReviewMarker('[Review] Aufgabe'), true);
});

test('Hermes only selects tasks that are due or have no due date', () => {
  const now = new Date('2026-12-02T12:00:00.000Z');
  assert.equal(isTaskDue({ due_date: null }, now), true);
  assert.equal(isTaskDue({ due_date: '2026-12-02' }, now), true);
  assert.equal(isTaskDue({ due_date: '2026-12-03' }, now), false);
});

test('Hermes prioritizes overdue, high priority, and earliest due candidates', () => {
  const result = sortCandidates([
    { id: 'normal', priority: 'medium', due_date: '2026-12-01T00:00:00Z', created_at: '2026-11-01T00:00:00Z' },
    { id: 'high', priority: 'high', due_date: '2026-12-10T00:00:00Z', created_at: '2026-11-02T00:00:00Z' },
    { id: 'overdue', priority: 'low', due_date: '2026-11-01T00:00:00Z', created_at: '2026-11-03T00:00:00Z' },
  ], new Date('2026-11-30T03:00:00Z')).map((task) => task.id);
  assert.deepEqual(result, ['overdue', 'high', 'normal']);
});

test('Hermes pauses a step after the second failed attempt', () => {
  assert.equal(MAX_ATTEMPTS, 2);
  assert.equal(nextStepStatusAfterFailure(1), 'open');
  assert.equal(nextStepStatusAfterFailure(2), 'paused');
});

test('Hermes executes only the bounded internal action and returns a structured result', () => {
  assert.deepEqual(executeBoundedInternalAction(
    'internal_task_checkpoint',
    { id: 'task-1', title: 'Prepare internal summary' },
    new Date('2026-12-01T10:00:00.000Z'),
  ), {
    executed: ['internal_task_checkpoint'],
    created: ['structured_internal_result'],
    prepared: [],
    blocked: ['email_send', 'payment', 'external_system_write', 'arbitrary_domain_write'],
    next_steps: ['Human review may choose a next step; Hermes will not perform external actions.'],
    evidence: ['task:task-1', 'action:internal_task_checkpoint', 'at:2026-12-01T10:00:00.000Z'],
  });
});

test('Hermes rejects every action outside the bounded internal action', () => {
  assert.throws(
    () => executeBoundedInternalAction('send_email', { id: 'task-1', title: 'Send email' }, new Date()),
    /Unsupported Hermes action/,
  );
});
