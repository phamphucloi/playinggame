import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";
import defaultSettings from "../../data/settings.example.json" with { type: "json" };
import { serveSettings } from "../../server/settings.mjs";

const defaultFile = JSON.stringify(defaultSettings, null, 2) + "\n";
const objectKey = "settings.json";

function authorized(request) {
  const configured = process.env.WHEEL_ADMIN_TOKEN;
  const supplied = request.headers.get("X-Wheel-Admin-Token");
  if (!configured || !supplied) return false;
  const hash = value => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(configured), hash(supplied));
}

export default async function handler(request) {
  let response;
  if (request.method === "PUT" && !process.env.WHEEL_ADMIN_TOKEN) {
    response = Response.json({ error: "Chủ trang cần đặt WHEEL_ADMIN_TOKEN trên Netlify để bật lưu dữ liệu." }, { status: 503 });
  } else if (request.method === "PUT" && !authorized(request)) {
    response = Response.json({ error: "Nhập đúng mã chỉnh sửa để lưu danh sách." }, { status: 401 });
  } else {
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
  }
  response.headers.set("X-Wheel-Admin-Required", "true");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = { path: "/api/settings" };
