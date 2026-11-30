export class NotificationDispatcher {
  constructor(config = {}, request = fetch) { this.config = config; this.request = request; }
  status() { return { discord: Boolean(this.config.discordWebhookUrl), telegram: Boolean(this.config.telegramBotToken && this.config.telegramChatId) }; }
  async send(channel, event) {
    const text = `Security Knight · ${event.severity.toUpperCase()}\n${event.serverName} / ${event.source}\n\n${event.story}\n\n${event.ip || "Host event"} · ${event.matchedAt}\nIncident: ${event.groupKey || "connection-test"}`;
    let url;
    let body;
    if (channel === "discord") {
      url = new URL(this.config.discordWebhookUrl);
      if (url.protocol !== "https:" || url.hostname !== "discord.com" || !/^\/api\/webhooks\/\d+\/[\w-]+$/.test(url.pathname)) { throw new Error("Invalid Discord webhook configuration"); }
      url.searchParams.set("wait", "true");
      body = { username: "Security Knight", allowed_mentions: { parse: [] }, content: text.slice(0, 1900) };
    } else if (channel === "telegram") {
      if (!/^\d+:[\w-]+$/.test(this.config.telegramBotToken || "") || !/^-?\d+$/.test(this.config.telegramChatId || "")) { throw new Error("Invalid Telegram configuration"); }
      url = `https://api.telegram.org/bot${this.config.telegramBotToken}/sendMessage`;
      body = { chat_id: this.config.telegramChatId, text: text.slice(0, 3900), link_preview_options: { is_disabled: true } };
    } else { throw new Error("Unknown notification channel"); }
    const response = await this.request(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || (channel === "telegram" && payload.ok !== true)) { throw new Error(`${channel} rejected delivery (${response.status})`); }
    return { channel, status: "sent" };
  }
}
