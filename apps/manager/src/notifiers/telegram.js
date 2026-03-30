import { buildPlainTextAlert } from "./presentation.js";

export class TelegramNotifier {
  constructor({ token }) {
    this.id = "telegram";
    this.token = token;
  }

  isEnabled() {
    return Boolean(this.token);
  }

  canNotify(clientRecord) {
    return Boolean(clientRecord?.telegramChatId && clientRecord.features?.channels?.telegram);
  }

  async notifyThreatAlert({ clientRecord, threatEvent, blacklist }) {
    const response = await fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        chat_id: clientRecord.telegramChatId,
        text: buildPlainTextAlert({ clientRecord, threatEvent, blacklist }),
        disable_web_page_preview: true
      })
    });

    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Telegram send failed (${response.status}): ${details}`);
    }

    return {
      notifier: this.id,
      status: "sent"
    };
  }
}
