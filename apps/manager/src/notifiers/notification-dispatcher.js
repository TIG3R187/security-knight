export class NotificationDispatcher {
  constructor({ logger = console, notifiers = [] }) {
    this.logger = logger;
    this.notifiers = notifiers;
  }

  async notifyThreatAlert(payload) {
    const results = [];

    for (const notifier of this.notifiers) {
      if (!notifier?.isEnabled?.()) {
        continue;
      }

      if (!notifier.canNotify?.(payload.clientRecord)) {
        continue;
      }

      try {
        const result = await notifier.notifyThreatAlert(payload);
        results.push(result || { notifier: notifier.id, status: "sent" });
      } catch (error) {
        this.logger.error?.(`[notify] ${notifier.id} failed`, error);
        results.push({
          notifier: notifier.id,
          status: "failed",
          error: error.message
        });
      }
    }

    return results;
  }
}
