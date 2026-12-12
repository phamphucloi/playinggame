import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { parseSettings, servePage, serveSettings } from "./server/settings.mjs";

const dataFile = process.env.WHEEL_SETTINGS_FILE
  ? resolve(process.env.WHEEL_SETTINGS_FILE)
  : fileURLToPath(new URL("./data/settings.json", import.meta.url));
const defaultFile = await readFile(new URL("./data/settings.example.json", import.meta.url), "utf8");
parseSettings(defaultFile);

const revisionOf = text => createHash("sha256").update(text).digest("hex");
let writeQueue = Promise.resolve();
const store = {
  async read() {
    try {
      const text = await readFile(dataFile, "utf8");
      return { text, revision: revisionOf(text) };
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  },
  write(text, revision) {
    const task = writeQueue.then(async () => {
      const current = await store.read();
      if ((current?.revision ?? null) !== revision) return null;
      const temporary = `${dataFile}.${randomUUID()}.tmp`;
      await mkdir(dirname(dataFile), { recursive: true });
      try {
        await writeFile(temporary, text, { encoding: "utf8", flag: "wx" });
        await rename(temporary, dataFile);
      } finally {
        await unlink(temporary).catch(error => {
          if (error.code !== "ENOENT") throw error;
        });
      }
      return revisionOf(text);
    });
    writeQueue = task.catch(() => {});
    return task;
  },
};

const host = process.env.WHEEL_HOST || "127.0.0.1";
const port = Number(process.env.WHEEL_PORT || 3000);
const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, "http://127.0.0.1");
    const init = { method: incoming.method, headers: incoming.headers };
    if (incoming.method === "PUT") {
      init.body = Readable.toWeb(incoming);
      init.duplex = "half";
    }
    const request = new Request(url, init);
    const response = url.pathname === "/api/settings"
      ? await serveSettings(request, store, defaultFile)
      : await servePage(request, filename => readFile(new URL(`./dist/${filename}`, import.meta.url)));
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(response.body ? Buffer.from(await response.arrayBuffer()) : undefined);
  } catch {
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end();
  }
});

server.listen(port, host, () => {
  console.log(`Vòng quay đang chạy tại http://${host}:${server.address().port}`);
});
