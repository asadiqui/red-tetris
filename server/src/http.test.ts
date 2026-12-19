import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createGameServer } from "./index.js";

describe("HTTP client serving", () => {
  let buildDirectory: string | undefined;
  let currentServer: ReturnType<typeof createGameServer> | undefined;

  afterEach(async () => {
    if (currentServer) {
      const server = currentServer;
      currentServer = undefined;
      await new Promise<void>((resolve) => server.io.close(() => resolve()));
    }
    if (buildDirectory) {
      const directory = buildDirectory;
      buildDirectory = undefined;
      await rm(directory, { recursive: true, force: true });
    }
  });

  async function setup(withBuild = true) {
    buildDirectory = await mkdtemp(join(tmpdir(), "red-tetris-client-"));
    if (withBuild) {
      await mkdir(join(buildDirectory, "assets"));
      await writeFile(
        join(buildDirectory, "index.html"),
        '<!doctype html><script type="module" src="/assets/app.js"></script>',
      );
      await writeFile(
        join(buildDirectory, "assets", "app.js"),
        "window.redTetris = true",
      );
      await writeFile(join(buildDirectory, "favicon.svg"), "<svg></svg>");
      await writeFile(join(buildDirectory, ".env"), "SECRET=do-not-serve");
      await writeFile(
        join(buildDirectory, "assets", "app.js.map"),
        '{"sources":[]}',
      );
      await mkdir(join(buildDirectory, "node_modules"));
      await writeFile(
        join(buildDirectory, "node_modules", "private.js"),
        "do-not-serve",
      );
    }

    currentServer = createGameServer(
      undefined,
      undefined,
      undefined,
      buildDirectory,
    );
    await new Promise<void>((resolve, reject) => {
      currentServer!.httpServer.once("error", reject);
      currentServer!.httpServer.listen(0, "127.0.0.1", resolve);
    });
    const address = currentServer.httpServer.address();
    if (!address || typeof address === "string")
      throw new Error("Expected TCP listener");
    return `http://127.0.0.1:${address.port}`;
  }

  it("serves the built entry and static assets for root and valid room/player routes", async () => {
    const baseUrl = await setup();
    const root = await fetch(baseUrl);
    expect(root.status).toBe(200);
    expect(root.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(await root.text()).toContain('src="/assets/app.js"');

    const nested = await fetch(`${baseUrl}/red/Alice`);
    expect(nested.status).toBe(200);
    expect(await nested.text()).toContain("<!doctype html>");

    const encoded = await fetch(
      `${baseUrl}/red%20room/Alice%20Smith?from=refresh`,
    );
    expect(encoded.status).toBe(200);

    const script = await fetch(`${baseUrl}/assets/app.js`);
    expect(script.status).toBe(200);
    expect(script.headers.get("content-type")).toBe(
      "text/javascript; charset=utf-8",
    );
    expect(await script.text()).toBe("window.redTetris = true");

    const favicon = await fetch(`${baseUrl}/favicon.svg`);
    expect(favicon.headers.get("content-type")).toBe("image/svg+xml");
  });

  it("returns real 404s for missing assets and invalid SPA paths", async () => {
    const baseUrl = await setup();
    for (const path of [
      "/assets/missing.js",
      "/favicon.png",
      "/one/two/three",
      "/unknown",
      "//Alice",
      "/red/%00Alice",
      `/${"r".repeat(65)}/Alice`,
    ]) {
      const response = await fetch(`${baseUrl}${path}`);
      expect(response.status, path).toBe(404);
      expect(response.headers.get("content-type")).toBe(
        "text/plain; charset=utf-8",
      );
      expect(await response.text()).not.toContain("<!doctype html>");
    }
  });

  it("rejects malformed percent-encoding instead of treating it as a route", async () => {
    const baseUrl = await setup();
    const response = await fetch(`${baseUrl}/%E0%A4%A`);
    expect(response.status).toBe(400);
    expect(await response.text()).toBe("Bad request");
  });

  it("does not expose dotfiles, source maps, dependency directories, or paths outside the build", async () => {
    const baseUrl = await setup();
    for (const path of [
      "/.env",
      "/assets/app.js.map",
      "/node_modules/private.js",
      "/..%2F.env",
    ]) {
      expect((await fetch(`${baseUrl}${path}`)).status, path).toBe(404);
    }
  });

  it("supports HEAD and rejects methods other than GET and HEAD", async () => {
    const baseUrl = await setup();
    const head = await fetch(baseUrl, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");

    expect((await fetch(baseUrl, { method: "POST" })).status).toBe(405);
    expect(
      (await fetch(baseUrl, { method: "POST" })).headers.get("allow"),
    ).toBe("GET, HEAD");
  });

  it("reports a missing client build without failing server startup", async () => {
    const baseUrl = await setup(false);
    const unavailable = await fetch(baseUrl);
    expect(unavailable.status).toBe(503);
    expect(await unavailable.text()).toContain("Client build is unavailable");
  });
});
