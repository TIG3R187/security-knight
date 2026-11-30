import "dotenv/config";
if (!/^\d+:[\w-]+$/.test(process.env.TELEGRAM_BOT_TOKEN || "")) { throw new Error("Set TELEGRAM_BOT_TOKEN in your local .env, then send /start to your bot first"); }
const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getUpdates`, { signal: AbortSignal.timeout(10000), redirect: "error" });
const payload = await response.json();
if (!response.ok || !payload.ok) { throw new Error("Telegram could not list updates. Check the token and ensure this bot has no active webhook."); }
const chats = new Map();
for (const update of payload.result || []) { const chat = update.message?.chat || update.channel_post?.chat || update.my_chat_member?.chat; if (chat) { chats.set(chat.id, { id: chat.id, type: chat.type, name: chat.title || chat.first_name || chat.username }); } }
console.table([...chats.values()]);
if (!chats.size) { console.log("No chats yet. Open the bot in Telegram, send /start (or add it to your group and send a command), then retry."); }
console.log("Copy the intended chat id into TELEGRAM_CHAT_ID in .env and restart the manager. Your bot token was not printed.");
