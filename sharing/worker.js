const ALLOWED_ORIGIN = "https://mathyspiano.github.io";
const MAX_BODY_BYTES = 8 * 1024 * 1024;

function json(data, status = 200, origin = ALLOWED_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store"
    }
  });
}

function validPayload(data) {
  const song = data?.song;
  return data?.app === "PianoBook" &&
    data?.type === "single-song" &&
    data?.version === 1 &&
    song && typeof song.title === "string" &&
    song.title.trim().length > 0 && song.title.length <= 140 &&
    ["want", "learning", "learned", "mastered"].includes(song.status) &&
    Array.isArray(song.parts) && song.parts.every(part => part === "P" || part === "M") &&
    typeof song.chords === "string" && song.chords.length <= 20000 &&
    typeof song.notes === "string" && song.notes.length <= 20000 &&
    (data.recording === null ||
      (data.recording && typeof data.recording.type === "string" &&
       typeof data.recording.data === "string" &&
       data.recording.data.length <= 7 * 1024 * 1024));
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (origin && origin !== ALLOWED_ORIGIN) {
      return new Response("Origin not allowed", { status: 403 });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400"
        }
      });
    }

    const url = new URL(request.url);
    if (url.pathname === "/api/share" && request.method === "POST") {
      const length = Number(request.headers.get("Content-Length") || 0);
      if (length > MAX_BODY_BYTES) return json({ error: "Fichier trop volumineux (8 Mo maximum)." }, 413);
      let payload;
      try {
        const raw = await request.text();
        if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
          return json({ error: "Fichier trop volumineux (8 Mo maximum)." }, 413);
        }
        payload = JSON.parse(raw);
      } catch {
        return json({ error: "Données JSON invalides." }, 400);
      }
      if (!validPayload(payload)) return json({ error: "Le chant envoyé n'est pas valide." }, 400);

      const id = [...crypto.getRandomValues(new Uint8Array(16))]
        .map(byte => byte.toString(16).padStart(2, "0")).join("");
      await env.PIANOBOOK_SHARES.put(id, JSON.stringify(payload), {
        httpMetadata: { contentType: "application/json; charset=utf-8" }
      });
      return json({ id });
    }

    const match = url.pathname.match(/^\/api\/share\/([a-f0-9]{32})$/);
    if (match && request.method === "GET") {
      const object = await env.PIANOBOOK_SHARES.get(match[1]);
      if (!object) return json({ error: "Ce lien est introuvable." }, 404);
      return new Response(object.body, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }

    return json({ error: "Route introuvable." }, 404);
  }
};
