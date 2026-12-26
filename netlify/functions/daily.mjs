import { due } from "../../server/daily.mjs";
export const config = { schedule: "0 4,5 * * *" };
export default async () => {
  if (!due(new Date())) return;
  const { secret } = JSON.parse(
    Buffer.from(process.env.TRACKER_WORKER, "base64").toString(),
  );
  const response = await fetch(
    new URL("/.netlify/functions/scan-background", process.env.URL),
    {
      method: "POST",
      headers: { "x-tracker": secret },
      redirect: "error",
      body: "{}",
    },
  );
  if (response.status !== 202)
    throw Error("Scan not accepted: " + response.status);
};
