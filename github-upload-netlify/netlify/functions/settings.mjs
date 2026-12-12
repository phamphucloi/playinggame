import { getStore } from "@netlify/blobs";
import defaultSettings from "../../data/settings.example.json" with { type: "json" };
import { serveSettings } from "../../server/settings.mjs";

const defaultFile = JSON.stringify(defaultSettings, null, 2) + "\n";
const objectKey = "settings.json";

export default async function handler(request) {
  let response;
  try {
    const blobs = getStore({ name: "wheel-settings", consistency: "strong" });
    const store = {
      async read() {
        const object = await blobs.getWithMetadata(objectKey, { type: "text" });
        return object ? { text: object.data, revision: object.etag } : null;
      },
      async write(text, revision) {
        const condition = revision === null ? { onlyIfNew: true } : { onlyIfMatch: revision };
        const saved = await blobs.set(objectKey, text, condition);
        if (!saved.modified) return null;
        if (!saved.etag) throw new Error("Missing revision after save");
        return saved.etag;
      },
    };
    response = await serveSettings(request, store, defaultFile);
  } catch {
    response = Response.json({ error: "Chưa kết nối được kho dữ liệu trên Netlify. Vui lòng thử lại." }, { status: 503 });
  }
  response.headers.set("X-Wheel-Storage", "netlify-blobs");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = { path: "/api/settings" };
