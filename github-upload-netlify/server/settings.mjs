export const files = {
  "index.html": "text/html; charset=utf-8",
  "styles.css": "text/css; charset=utf-8",
  "wheel.js": "text/javascript; charset=utf-8",
};

const revisionHeader = "X-Wheel-Revision";
const newFile = "missing";
const maxFileSize = 1024 * 1024;

export function parseSettings(text) {
  const { players, penalties, rules } = JSON.parse(text.replace(/^\uFEFF/, "")) ?? {};
  const positiveInt = value => Number.isSafeInteger(value) && value > 0;
  const validPlayer = player => player
    && typeof player.name === "string" && player.name.trim() && typeof player.group === "string"
    && (player.score === null || Number.isFinite(player.score));
  const validRule = rule => {
    if (!rule) return false;
    const { type, count, rank, order } = rule;
    if (type === "group") return count === undefined || positiveInt(count);
    if (type === "random" || type === "eachGroup") return positiveInt(count);
    if (type === "mvp" || type === "teamMvp") {
      const validOrder = order === undefined || order === "asc" || order === "desc";
      return validOrder && (type === "teamMvp" || (positiveInt(rank) && positiveInt(count)));
    }
    return type === "selected" || type === "others" || type === "all";
  };
  if (!Array.isArray(players) || !players.every(validPlayer)
    || !Array.isArray(penalties) || !penalties.every(item => typeof item === "string" && item.trim())
    || !Array.isArray(rules) || !rules.every(validRule)) {
    throw new Error("Dữ liệu trong tệp JSON không đúng định dạng.");
  }
  return { players, penalties, rules };
}

function fileResponse(data, revision) {
  return new Response(data, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      [revisionHeader]: revision ?? newFile,
    },
  });
}

function settingsError(status, error) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function serveSettings(request, store, defaultFile) {
  try {
    if (request.method === "GET") {
      const current = await store.read();
      if (current) parseSettings(current.text);
      return fileResponse(current?.text ?? defaultFile, current?.revision);
    }

    if (request.method !== "PUT") {
      return new Response(null, { status: 405, headers: { Allow: "GET, PUT" } });
    }

    const revision = request.headers.get(revisionHeader);
    if (!revision) return settingsError(428, "Tải lại dữ liệu trước khi lưu.");
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return settingsError(415, "Dữ liệu gửi lên phải là JSON.");
    }
    if (Number(request.headers.get("content-length")) > maxFileSize) {
      return settingsError(413, "Tệp dữ liệu vượt quá 1 MB.");
    }

    const incoming = await request.arrayBuffer();
    if (incoming.byteLength > maxFileSize) return settingsError(413, "Tệp dữ liệu vượt quá 1 MB.");
    let text;
    try {
      text = JSON.stringify(parseSettings(new TextDecoder().decode(incoming)), null, 2) + "\n";
    } catch {
      return settingsError(400, "Dữ liệu trong tệp JSON không đúng định dạng.");
    }
    if (new TextEncoder().encode(text).byteLength > maxFileSize) {
      return settingsError(413, "Tệp dữ liệu vượt quá 1 MB.");
    }

    const saved = await store.write(text, revision === newFile ? null : revision);
    if (saved === null) {
      return settingsError(412, "Tệp đã được cập nhật ở nơi khác. Tải lại trang để lấy dữ liệu mới.");
    }
    return fileResponse(text, saved);
  } catch {
    return settingsError(500, "Chưa đọc hoặc ghi được tệp JSON. Vui lòng thử lại.");
  }
}

export async function servePage(request, readAsset) {
  const pathname = new URL(request.url).pathname;
  const filename = pathname === "/" ? "index.html" : pathname.slice(1);
  if (!Object.hasOwn(files, filename)) return new Response(null, { status: 404 });
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  return new Response(request.method === "HEAD" ? null : await readAsset(filename), {
    headers: { "Content-Type": files[filename], "Cache-Control": "no-cache" },
  });
}
