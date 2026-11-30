const test = require('node:test');
const assert = require('node:assert/strict');

const {
  MAX_ATTEMPTS,
  hasReviewMarker,
  shouldProcessTask,
  sortCandidates,
  nextStepStatusAfterFailure,
} = require('../lib/hermes-task-ai-core.js');

test('Hermes excludes done and review-paused tasks but accepts enabled open tasks', () => {
  assert.equal(shouldProcessTask({ ai_enabled: true, status: 'open', title: 'Aufgabe' }), true);
  assert.equal(shouldProcessTask({ ai_enabled: true, status: 'done', title: 'Aufgabe' }), false);
  assert.equal(shouldProcessTask({ ai_enabled: true, status: 'in_progress', title: '[Review] Aufgabe' }), false);
  assert.equal(hasReviewMarker('[Review] Aufgabe'), true);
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
