import { connect, credentials } from "../../server/store.mjs";
import { notify } from "../../server/telegram.mjs";

export const config = { schedule: "10 * * * *" };

export default async () => {
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) return;
  try {
    const count = await connect(credentials(), notify);
    if (count) console.log("Telegram notifications sent", count);
  } catch {
    // Network exceptions can contain a Telegram API URL with the bot token.
    throw Error("Telegram check failed. Retrying on the next scheduled run.");
  }
};
