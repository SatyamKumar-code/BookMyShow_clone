const state = {
  startedAt: Date.now(),
  cacheHits: 0,
  cacheMisses: 0,
  jobs: {
    lockCleanup: { lastRunAt: null, lastProcessedCount: 0, runs: 0, lastError: null },
    missedShowSync: { lastRunAt: null, lastProcessedCount: 0, runs: 0, lastError: null },
    showReminders: { lastRunAt: null, lastProcessedCount: 0, runs: 0, lastError: null },
  },
};

export function recordCacheEvent(isHit) {
  if (isHit) state.cacheHits += 1;
  else state.cacheMisses += 1;
}

export function computeCacheHitRatePercent(hits, misses) {
  const total = (Number(hits) || 0) + (Number(misses) || 0);
  if (total === 0) return 0;
  return Number((((Number(hits) || 0) / total) * 100).toFixed(1));
}

export function recordJobRun(jobName, processedCount = 0, errorMessage = null) {
  const target = state.jobs[jobName];
  if (!target) return;
  target.lastRunAt = new Date().toISOString();
  target.lastProcessedCount = Number(processedCount) || 0;
  target.runs += 1;
  target.lastError = errorMessage || null;
}

export function getMetricsSnapshot() {
  const mem = process.memoryUsage();
  return {
    uptimeSeconds: Math.floor((Date.now() - state.startedAt) / 1000),
    memoryRssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
    cache: {
      hits: state.cacheHits,
      misses: state.cacheMisses,
      hitRatePercent: computeCacheHitRatePercent(state.cacheHits, state.cacheMisses),
    },
    jobs: {
      lockCleanup: { ...state.jobs.lockCleanup },
      missedShowSync: { ...state.jobs.missedShowSync },
      showReminders: { ...state.jobs.showReminders },
    },
  };
}
