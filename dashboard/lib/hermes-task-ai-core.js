const MAX_ATTEMPTS = 2;

function hasReviewMarker(title) {
  return /^\[Review\](?:\s|$)/i.test(title.trim());
}

function shouldProcessTask(task) {
  return Boolean(task.ai_enabled) && (task.status === 'open' || task.status === 'in_progress') && !hasReviewMarker(task.title || '');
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

module.exports = { MAX_ATTEMPTS, hasReviewMarker, shouldProcessTask, sortCandidates, nextStepStatusAfterFailure };