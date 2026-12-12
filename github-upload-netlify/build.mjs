import { mkdir, readFile, writeFile } from "node:fs/promises";
import { files, parseSettings } from "./server/settings.mjs";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [settingsSource, workerSource, defaultFile, sources] = await Promise.all([
  read("./server/settings.mjs"),
  read("./server/worker.mjs"),
  read("./data/settings.example.json"),
  Promise.all(Object.keys(files).map(async filename => [filename, await read(`./dist/${filename}`)])),
]);

parseSettings(defaultFile);
const buildDir = new URL("./dist/server/", import.meta.url);
await mkdir(buildDir, { recursive: true });
await writeFile(new URL("index.js", buildDir), [
  settingsSource,
  `const defaultFile = ${JSON.stringify(defaultFile)};`,
  `const assets = ${JSON.stringify(Object.fromEntries(sources))};`,
  workerSource,
].join("\n"));
