import { timingSafeEqual } from "node:crypto";
import { sendText } from "../../server/telegram.mjs";

export default async function handleStart(request) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const expected = Buffer.from(process.env.TELEGRAM_WEBHOOK_SECRET || "");
  const provided = Buffer.from(request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "");
  if (!expected.length || expected.length !== provided.length ||
      !timingSafeEqual(expected, provided)) {
    return new Response(null, { status: 403 });
  }

  const update = await request.json().catch(() => null);
  const message = update?.message;
  if (message?.chat?.type === "private" &&
      String(message.chat.id) === process.env.TELEGRAM_CHAT_ID &&
      /^\/start(?:@artistgigtracker_bot)?(?:\s|$)/i.test(message.text || "")) {
    try {
      await sendText(
        "✅ Je bent gekoppeld aan Gig Tracker.\n\nIk controleer elk uur om tien over het hele uur of er nieuwe gigs in de geselecteerde landen zijn gepubliceerd. Je krijgt per nieuwe gig een bericht.\n\nhttps://artist-gig-tracker.netlify.app/",
      );
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  return new Response(null, { status: 200 });
}
