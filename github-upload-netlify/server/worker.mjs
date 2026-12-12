const objectKey = "settings.json";

function bucketStore(bucket) {
  return {
    async read() {
      const object = await bucket.get(objectKey);
      return object ? { text: await object.text(), revision: object.etag } : null;
    },
    async write(text, revision) {
      const onlyIf = revision === null
        ? new Headers({ "If-None-Match": "*" })
        : { etagMatches: revision };
      const result = await bucket.put(objectKey, text, {
        onlyIf,
        httpMetadata: { contentType: "application/json; charset=utf-8" },
      });
      return result?.etag ?? null;
    },
  };
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === "/api/settings") {
      return serveSettings(request, bucketStore(env.BUCKET), defaultFile);
    }
    return servePage(request, filename => assets[filename]);
  },
};
