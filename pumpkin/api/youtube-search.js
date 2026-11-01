export default async function handler(req, res) {
  const query = String(req.query?.q || "").trim();
  if (!query) return res.status(400).json({ error: "Enter a song or artist to search." });
  if (query.length > 120) return res.status(400).json({ error: "Search query is too long." });
  try {
    const headers = {
      "User-Agent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      "Accept-Language": "en-US,en;q=0.9",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
    };
    let response = null;
    let lastFetchError = null;
    for (const host of ["https://m.youtube.com", "https://www.youtube.com"]) {
      try {
        const url = new URL("/results", host);
        url.searchParams.set("search_query", query);
        response = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
        if (response.ok) break;
        lastFetchError = new Error("YouTube search request failed: " + response.status);
        response = null;
      } catch (error) {
        lastFetchError = error;
        response = null;
      }
    }
    if (!response) {
      const cause = lastFetchError?.cause;
      console.error("Pumpkin YouTube hosts unavailable:", {
        message: lastFetchError?.message || "Unknown fetch error",
        cause: cause?.message || null,
        code: cause?.code || null
      });
      throw new Error("Unable to connect to YouTube search hosts");
    }
    const html = await response.text();
    const marker = "ytInitialData";
    const markerAt = html.indexOf(marker);
    if (markerAt < 0) throw new Error("YouTube search data was not present in the response");
    const jsonStart = html.indexOf("{", markerAt + marker.length);
    if (jsonStart < 0) throw new Error("YouTube search data was incomplete");
    let depth = 0, inString = false, escaped = false, jsonEnd = -1;
    for (let i = jsonStart; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === "\"") inString = false;
        continue;
      }
      if (ch === "\"") inString = true;
      else if (ch === "{") depth++;
      else if (ch === "}") { depth--; if (depth === 0) { jsonEnd = i + 1; break; } }
    }
    if (jsonEnd < 0) throw new Error("YouTube search data could not be read");
    const data = JSON.parse(html.slice(jsonStart, jsonEnd));
    const renderers = [];
    const walk = (value) => {
      if (!value || typeof value !== "object") return;
      if (value.videoRenderer) renderers.push(value.videoRenderer);
      for (const child of Object.values(value)) walk(child);
    };
    walk(data);
    const items = renderers.map((video) => ({
      id: video.videoId,
      title: (video.title?.runs || []).map((part) => part.text || "").join("") || video.title?.simpleText || "YouTube video",
      channel: (video.ownerText?.runs || video.shortBylineText?.runs || []).map((part) => part.text || "").join("") || "YouTube",
      thumbnail: (video.thumbnail?.thumbnails || []).slice(-1)[0]?.url || ""
    })).filter((item) => /^[a-zA-Z0-9_-]{11}$/.test(item.id)).slice(0, 12);
    return res.status(200).setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300").json({ items });
  } catch (error) {
    console.error("Pumpkin YouTube search failed:", error?.message || error, error?.cause?.code || "");
    return res.status(502).json({ error: "YouTube search is temporarily unavailable. Please try again or paste a video link." });
  }
}