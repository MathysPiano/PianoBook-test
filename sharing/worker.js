const ALLOWED_ORIGIN = "https://mathyspiano.github.io";
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const MAX_RECORDING_CHARS = 7 * 1024 * 1024;
const SHARE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// Hard safety caps for this prototype. These are service-level limits,
// not a guarantee against provider-side charges or abuse.
const MAX_SHARES_PER_DAY = 20;
const MAX_SHARES_TOTAL = 500;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store",
      "Vary": "Origin"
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
    Array.isArray(song.parts) && song.parts.length <= 2 &&
    song.parts.every(part => part === "P" || part === "M") &&
    typeof song.chords === "string" && song.chords.length <= 20000 &&
    typeof song.notes === "string" && song.notes.length <= 20000 &&
    (data.recording === null ||
      (data.recording && typeof data.recording.type === "string" &&
       data.recording.type.length <= 120 &&
       typeof data.recording.data === "string" &&
       data.recording.data.length <= MAX_RECORDING_CHARS));
}

function makeId() {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (origin !== ALLOWED_ORIGIN) {
      return new Response("Origin not allowed", { status: 403 });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    const url = new URL(request.url);

    if (url.pathname === "/api/share" && request.method === "POST") {
      const length = Number(request.headers.get("Content-Length") || 0);
      if (length > MAX_BODY_BYTES) {
        return json({ error: "Fichier trop volumineux (8 Mo maximum)." }, 413);
      }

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
      if (!validPayload(payload)) {
        return json({ error: "Le chant envoyé n'est pas valide." }, 400);
      }

      // These counters require a Workers KV binding named PIANOBOOK_LIMITS.
      // Fail closed if it is missing or unavailable: do not create billable R2 writes.
      if (!env.PIANOBOOK_LIMITS) {
        return json({ error: "Service momentanément désactivé : protection de quota non configurée." }, 503);
      }

      const now = Date.now();
      const day = new Date(now).toISOString().slice(0, 10);
      const dailyKey = `daily:${day}`;
      const totalKey = "total-shares";
      let dailyCount = 0;
      let totalCount = 0;

      try {
        dailyCount = Number(await env.PIANOBOOK_LIMITS.get(dailyKey) || 0);
        totalCount = Number(await env.PIANOBOOK_LIMITS.get(totalKey) || 0);
      } catch {
        return json({ error: "Protection de quota indisponible : partage temporairement bloqué." }, 503);
      }

      if (dailyCount >= MAX_SHARES_PER_DAY || totalCount >= MAX_SHARES_TOTAL) {
        return json({ error: "Limite de partage atteinte. Réessaie plus tard." }, 429);
      }

      const id = makeId();
      const expiresAt = now + SHARE_TTL_MS;
      const stored = { ...payload, shareCreatedAt: now, shareExpiresAt: expiresAt };

      try {
        await env.PIANOBOOK_SHARES.put(id, JSON.stringify(stored), {
          expiration: Math.floor(expiresAt / 1000),
          httpMetadata: { contentType: "application/json; charset=utf-8" }
        });
        // Increment after successful R2 write. KV is not transactional, so the
        // counters are conservative safeguards, not exact billing meters.
        await env.PIANOBOOK_LIMITS.put(dailyKey, String(dailyCount + 1), {
          expirationTtl: 60 * 60 * 24 * 3
        });
        await env.PIANOBOOK_LIMITS.put(totalKey, String(totalCount + 1));
      } catch {
        // If counters cannot be updated, fail closed and remove the object.
        try { await env.PIANOBOOK_SHARES.delete(id); } catch {}
        return json({ error: "Impossible d'enregistrer le partage avec les protections actives." }, 503);
      }

      return json({ id, expiresAt });
    }

    const match = url.pathname.match(/^\/api\/share\/([a-f0-9]{32})$/);
    if (match && request.method === "GET") {
      const object = await env.PIANOBOOK_SHARES.get(match[1]);
      if (!object) return json({ error: "Ce lien est introuvable ou expiré." }, 404);

      let data;
      try {
        data = await object.json();
      } catch {
        return json({ error: "Données de partage invalides." }, 500);
      }
      if (!Number.isFinite(data.shareExpiresAt) || Date.now() >= data.shareExpiresAt) {
        try { await env.PIANOBOOK_SHARES.delete(match[1]); } catch {}
        return json({ error: "Ce lien a expiré après 30 jours." }, 410);
      }

      return json(data);
    }

    return json({ error: "Route introuvable." }, 404);
  }
};
