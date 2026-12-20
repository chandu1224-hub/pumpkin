function nextPacificMidnight(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric", month: "2-digit", day: "2-digit",
    timeZoneName: "shortOffset"
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const nextDate = new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day) + 1));
  const year = nextDate.getUTCFullYear();
  const month = String(nextDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(nextDate.getUTCDate()).padStart(2, "0");
  const offsetMatch = values.timeZoneName.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  const offsetMinutes = offsetMatch
    ? (offsetMatch[1] === "-" ? -1 : 1) * (Number(offsetMatch[2]) * 60 + Number(offsetMatch[3] || 0))
    : -new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" })).getTimezoneOffset();
  return Date.UTC(year, nextDate.getUTCMonth(), Number(day)) - offsetMinutes * 60_000;
}

function isQuotaExceeded(data) {
  const errors = data?.error?.errors || [];
  return errors.some((item) => ["quotaExceeded", "dailyLimitExceeded"].includes(item.reason))
    || /quota.*exceed|daily limit.*exceed/i.test(data?.error?.message || "");
}

export default async function handler(req, res) {
  // Capacitor Android WebView runs on https://localhost, which is a
  // different origin from the hosted Vercel API. Allow this public,
  // read-only search endpoint to be called by the installed app.
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "86400");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") {
    return res.status(405).setHeader("Allow", "GET, OPTIONS").json({
      error: "Method not allowed."
    });
  }

  const query = String(req.query?.q || "").trim();
  if (!query) return res.status(400).json({ error: "Enter a song or artist to search." });
  if (query.length > 120) return res.status(400).json({ error: "Search query is too long." });

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "YouTube search is not configured yet. Please try again later."
    });
  }

  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("q", query);
  url.searchParams.set("type", "video");
  url.searchParams.set("maxResults", "10");
  url.searchParams.set("videoEmbeddable", "true");
  url.searchParams.set("regionCode", "IN");
  url.searchParams.set("key", apiKey);

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const data = await response.json();

    if (!response.ok) {
      if (response.status === 403 && isQuotaExceeded(data)) {
        const resetAt = nextPacificMidnight();
        const secondsUntilReset = Math.max(60, Math.ceil((resetAt - Date.now()) / 1000));
        return res
          .status(429)
          .setHeader("Cache-Control", `public, s-maxage=${secondsUntilReset}, stale-while-revalidate=0`)
          .json({
            quotaExceeded: true,
            resetAt,
            error: "Sorry for the inconvenience! Today's free YouTube search limit has been reached. Song search is paused and will be available again after YouTube's daily quota reset."
          });
      }

      console.error("YouTube Data API search failed:", response.status, data?.error?.message || "Unknown API error");
      return res.status(response.status >= 500 ? 502 : response.status).json({
        error: "YouTube song search is temporarily unavailable. Please try again."
      });
    }

    const items = (data.items || []).map((item) => ({
      id: item.id?.videoId,
      title: item.snippet?.title || "YouTube video",
      channel: item.snippet?.channelTitle || "YouTube",
      thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || ""
    })).filter((item) => /^[a-zA-Z0-9_-]{11}$/.test(item.id || ""));

    return res
      .status(200)
      .setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300")
      .json({ items });
  } catch (error) {
    console.error("YouTube Data API request failed:", error?.message || error);
    return res.status(502).json({
      error: "YouTube song search is temporarily unavailable. Please try again."
    });
  }
}
