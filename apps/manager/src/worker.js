export function createWorker({ storage, notifier, storyService }) {
  let running = false;
  let timer;
  let active;
  async function tick() {
    if (running) { return; }
    running = true;
    try {
      for (let i = 0; i < 10; i++) {
        const job = storage.nextJob();
        if (!job) { break; }
        try {
          const event = job.payload.event;
          if (storage.getSettings().mutedSources.includes(event.source)) { storage.saveJob(job, { complete: true }); continue; }
          if (!job.payload.enriched) {
            event.story = await storyService.generate(event);
            storage.updateIncident(job.payload.incidentId, { story: event.story });
            job.payload.enriched = true;
            storage.saveJob(job, { checkpoint: true });
          }
          for (const [channel, enabled] of Object.entries(notifier.status())) {
            if (!enabled || job.payload.delivered.includes(channel)) { continue; }
            await notifier.send(channel, event);
            job.payload.delivered.push(channel);
            storage.saveJob(job, { checkpoint: true });
          }
          storage.saveJob(job, { complete: true });
        } catch { storage.saveJob(job, { error: true }); }
      }
    } finally { running = false; }
  }
  return { tick, start() { timer = setInterval(() => { if (!active) { active = tick().catch(() => console.error("[worker] storage error; inspect local storage")).finally(() => { active = null; }); } }, 1000); timer.unref(); },
    async stop() { clearInterval(timer); if (active) { await active; } } };
}
