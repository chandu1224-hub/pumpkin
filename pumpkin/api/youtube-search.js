export default async function handler(req, res) {
  const query = String(req.query?.q || "").trim();
  if (!query) return res.status(400).json({ error: "Enter a song or artist to search." });
  if (query.length > 120) return res.status(400).json({ error: "Search query is too long." });
  try {
    const url = new URL("https://www.youtube.com/results");
    url.searchParams.set("search_query", query);
    const response = await fetch(url, { headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
      "Accept-Language": "en-US,en;q=0.9"
    }});
    if (!response.ok) throw new Error("YouTube search failed");
    const html = await response.text();
    const marker = "ytInitialData = ";
    const start = html.indexOf(marker);
    if (start < 0) throw new Error("Search data unavailable");
    const jsonStart = start + marker.length;
    const jsonEnd = html.indexOf(";</script>", jsonStart);
    if (jsonEnd < 0) throw new Error("Search data incomplete");
    const data = JSON.parse(html.slice(jsonStart, jsonEnd));
    const renderers = [];
    const walk = (value) => {
      if (!value || typeof value !== "object") return;
      if (value.videoRenderer) renderers.push(value.videoRenderer);
      for (const child of Object.values(value)) walk(child);
    };
    walk(data);
    const items = renderers.slice(0, 12).map((video) => ({
      id: video.videoId,
      title: (video.title?.runs || []).map((part) => part.text || "").join("") || "YouTube video",
      channel: (video.ownerText?.runs || video.shortBylineText?.runs || []).map((part) => part.text || "").join("") || "YouTube",
      thumbnail: (video.thumbnail?.thumbnails || []).slice(-1)[0]?.url || ""
    })).filter((item) => /^[a-zA-Z0-9_-]{11}$/.test(item.id));
    return res.status(200).setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300").json({ items });
  } catch {
    return res.status(502).json({ error: "Song search is temporarily unavailable. You can still paste a YouTube video link." });
  }
}