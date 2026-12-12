import { mkdir, readFile, writeFile } from "node:fs/promises";
import { files, parseSettings } from "./server/settings.mjs";

const output = new URL("./netlify-dist/", import.meta.url);
const defaultText = await readFile(new URL("./data/settings.example.json", import.meta.url), "utf8");
parseSettings(defaultText);
await mkdir(output, { recursive: true });
for (const filename of Object.keys(files)) {
  const text = await readFile(new URL(`./dist/${filename}`, import.meta.url), "utf8");
  await writeFile(new URL(filename, output), text);
}
