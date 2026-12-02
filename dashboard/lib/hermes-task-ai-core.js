const MAX_ATTEMPTS = 2;
const INTERNAL_ACTION = 'internal_task_checkpoint';

function hasReviewMarker(title) {
  return /^\[Review\](?:\s|$)/i.test(title.trim());
}

function shouldProcessTask(task) {
  return Boolean(task.ai_enabled) && (task.status === 'open' || task.status === 'in_progress') && !hasReviewMarker(task.title || '');
}

function isTaskDue(task, now = new Date()) {
  if (!task.due_date) return true;
  const due = new Date(task.due_date);
  return !Number.isNaN(due.getTime()) && due.getTime() <= now.getTime();
}

function sortCandidates(tasks, now = new Date()) {
  const nowMs = now.getTime();
  const priorityRank = { high: 0, medium: 1, low: 2 };
  return [...tasks].sort((a, b) => {
    const aDue = a.due_date ? new Date(a.due_date).getTime() : Number.POSITIVE_INFINITY;
    const bDue = b.due_date ? new Date(b.due_date).getTime() : Number.POSITIVE_INFINITY;
    return (aDue < nowMs ? 0 : 1) - (bDue < nowMs ? 0 : 1)
      || (priorityRank[a.priority] ?? 1) - (priorityRank[b.priority] ?? 1)
      || aDue - bDue
      || new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
  });
}

function nextStepStatusAfterFailure(attempt) { return attempt >= MAX_ATTEMPTS ? 'paused' : 'open'; }

function executeBoundedInternalAction(action, task, now = new Date()) {
  if (action !== INTERNAL_ACTION) throw new Error(`Unsupported Hermes action: ${action}`);
  return {
    executed: [INTERNAL_ACTION],
    created: ['structured_internal_result'],
    prepared: [],
    blocked: ['email_send', 'payment', 'external_system_write', 'arbitrary_domain_write'],
    next_steps: ['Human review may choose a next step; Hermes will not perform external actions.'],
    evidence: [`task:${task.id}`, `action:${INTERNAL_ACTION}`, `at:${now.toISOString()}`],
  };
}

module.exports = { MAX_ATTEMPTS, INTERNAL_ACTION, hasReviewMarker, shouldProcessTask, isTaskDue, sortCandidates, nextStepStatusAfterFailure, executeBoundedInternalAction };