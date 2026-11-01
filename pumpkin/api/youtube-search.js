export default async function handler(req, res) {
  const query = String(req.query?.q || "").trim();
  if (!query) return res.status(400).json({ error: "Enter a song or artist to search." });
  if (query.length > 120) return res.status(400).json({ error: "Search query is too long." });

  // These are the public instances currently listed by the Invidious project.
  // Try them concurrently so one unavailable instance does not block search.
  const instances = [
    "https://inv.nadeko.net",
    "https://invidious.nerdvpn.de",
    "https://yt.chocolatemoo53.com",
    "https://invidious.tiekoetter.com"
  ];

  const searchInstance = async (host) => {
    const url = new URL("/api/v1/search", host);
    url.searchParams.set("q", query);
    url.searchParams.set("type", "video");

    const response = await fetch(url, {
      headers: {
        "User-Agent": "Pumpkin/1.0 (music search)",
        "Accept": "application/json"
      },
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) throw new Error(host + " returned " + response.status);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error(host + " returned an invalid response");

    const items = data
      .filter((video) => video.type === "video" && /^[a-zA-Z0-9_-]{11}$/.test(video.videoId || ""))
      .map((video) => {
        const thumbnails = Array.isArray(video.videoThumbnails) ? video.videoThumbnails : [];
        const thumbnail = thumbnails.find((item) => item.quality === "maxres")
          || thumbnails.find((item) => item.quality === "high")
          || thumbnails[thumbnails.length - 1];

        return {
          id: video.videoId,
          title: video.title || "YouTube video",
          channel: video.author || "YouTube",
          thumbnail: thumbnail?.url || ""
        };
      })
      .slice(0, 12);

    return items;
  };

  try {
    const results = await Promise.any(instances.map(async (host) => {
      const items = await searchInstance(host);
      return { host, items };
    }));

    console.info("Pumpkin Invidious search succeeded:", results.host, results.items.length);
    return res
      .status(200)
      .setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300")
      .json({ items: results.items });
  } catch (error) {
    console.error("Pumpkin Invidious search failed on all instances:", error?.errors?.map((item) => item?.message || "Unknown error") || error?.message || error);
    return res.status(502).json({
      error: "Song search is temporarily unavailable. Please try again or paste a YouTube video link."
    });
  }
}
