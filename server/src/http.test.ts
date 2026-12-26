import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  InMemoryScoreStore,
  JsonScoreStore,
  type CompletedRoundScore,
  type ScoreStore,
} from "./bonus/score-store.js";
import { createGameServer } from "./index.js";

describe("HTTP client serving", () => {
  let buildDirectory: string | undefined;
  let scoreFilePath: string | undefined;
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
    if (scoreFilePath) {
      const filePath = scoreFilePath;
      scoreFilePath = undefined;
      await rm(filePath, { force: true });
    }
  });

  async function setup(withBuild = true, scoreStore?: ScoreStore) {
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
      await writeFile(
        join(buildDirectory, "leaderboard.json"),
        '{"static":true}',
      );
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
      scoreStore,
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

  it("returns real 404s for missing assets with known build-file extensions", async () => {
    const baseUrl = await setup();
    for (const path of [
      "/assets/missing.js",
      "/favicon.ico",
      "/assets/app.js.map",
    ]) {
      const response = await fetch(`${baseUrl}${path}`);
      expect(response.status, path).toBe(404);
      expect(response.headers.get("content-type")).toBe(
        "text/plain; charset=utf-8",
      );
      expect(await response.text()).not.toContain("<!doctype html>");
    }
  });

  it("serves the SPA for names with dots, rooms named assets, and encoded slashes", async () => {
    const baseUrl = await setup();
    for (const path of ["/red/J.Doe", "/assets/Alice", "/a%2Fb/alice"]) {
      const response = await fetch(`${baseUrl}${path}`);
      expect(response.status, path).toBe(200);
      expect(await response.text(), path).toContain("<!doctype html>");
    }
  });

  it("lets the client handle malformed and wrong-shape URLs", async () => {
    const baseUrl = await setup();
    for (const path of [
      "/red/100%",
      "/unknown",
      "/one/two/three",
      "//Alice",
      "/red/%00Alice",
      `/${"r".repeat(65)}/Alice`,
    ]) {
      const response = await fetch(`${baseUrl}${path}`);
      expect(response.status, path).toBe(200);
      expect(await response.text(), path).toContain("<!doctype html>");
    }
  });

  it("does not expose dotfiles, source maps, dependency directories, or paths outside the build", async () => {
    const baseUrl = await setup();
    for (const path of [
      "/.env",
      "/assets/app.js.map",
      "/node_modules/private.js",
      "/..%2F.env",
    ]) {
      const response = await fetch(`${baseUrl}${path}`);
      const shouldFallBackToSpa = path === "/.env" || path === "/..%2F.env";
      expect(response.status, path).toBe(shouldFallBackToSpa ? 200 : 404);
      if (shouldFallBackToSpa) {
        expect(await response.text(), path).toContain("<!doctype html>");
      }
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

  it("sets the security headers on the page, static files, JSON, and errors", async () => {
    const baseUrl = await setup();
    const responses = [
      await fetch(baseUrl),
      await fetch(`${baseUrl}/assets/app.js`),
      await fetch(`${baseUrl}/leaderboard.json`),
      await fetch(`${baseUrl}/assets/missing.js`),
      await fetch(baseUrl, { method: "POST" }),
    ];

    for (const response of responses) {
      expect(response.headers.get("content-security-policy")).toBe(
        "default-src 'self'; connect-src 'self' ws: wss:; font-src 'self' data:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      );
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    }
  });

  it("reports a missing client build without failing server startup", async () => {
    const baseUrl = await setup(false);
    const unavailable = await fetch(baseUrl);
    expect(unavailable.status).toBe(503);
    expect(await unavailable.text()).toContain("Client build is unavailable");
  });

  it("returns an empty leaderboard as JSON and takes precedence over a static file", async () => {
    const baseUrl = await setup();
    const response = await fetch(`${baseUrl}/leaderboard.json`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "application/json; charset=utf-8",
    );
    expect(await response.json()).toEqual({ entries: [] });
  });

  it("orders results stably, applies the default and requested limits, and exposes only contract fields", async () => {
    const store = new InMemoryScoreStore();
    const entries = Array.from(
      { length: 12 },
      (_, index): CompletedRoundScore => ({
        roundId: `round-${String(index).padStart(2, "0")}`,
        playerId: `player-${String(index).padStart(2, "0")}`,
        playerName: `Player ${index}`,
        score: index < 4 ? 100 : 100 + index,
        completedAt:
          index < 4
            ? "2026-12-22T12:00:00.000Z"
            : new Date(Date.UTC(2026, 11, index + 1)).toISOString(),
        mode: "classic",
      }),
    );
    await store.recordCompletedRound(entries);
    const baseUrl = await setup(true, store);

    const defaultResponse = await fetch(`${baseUrl}/leaderboard.json`);
    const defaultBody = await defaultResponse.json();
    expect(defaultResponse.status).toBe(200);
    expect(defaultBody.entries).toHaveLength(10);
    expect(defaultBody.entries[0]).toEqual({
      playerName: "Player 11",
      score: 111,
      completedAt: "2026-12-12T00:00:00.000Z",
      mode: "classic",
    });
    const full = await fetch(`${baseUrl}/leaderboard.json?limit=50`);
    const fullBody = await full.json();
    expect(
      fullBody.entries
        .slice(-4)
        .map((entry: { playerName: string }) => entry.playerName),
    ).toEqual(["Player 0", "Player 1", "Player 2", "Player 3"]);
    expect(defaultBody.entries[0]).not.toHaveProperty("roundId");
    expect(defaultBody.entries[0]).not.toHaveProperty("playerId");

    const one = await fetch(`${baseUrl}/leaderboard.json?limit=1`);
    expect((await one.json()).entries).toHaveLength(1);
    expect(fullBody.entries).toHaveLength(12);
  });

  it("defaults to Classic and returns only the requested mode with or without a limit", async () => {
    const store = new InMemoryScoreStore();
    await store.recordCompletedRound([
      {
        roundId: "classic",
        playerId: "p1",
        playerName: "Classic player",
        score: 10,
        completedAt: "2026-12-22T12:00:00.000Z",
        mode: "classic",
      },
      {
        roundId: "fast",
        playerId: "p2",
        playerName: "Fast player",
        score: 20,
        completedAt: "2026-12-22T12:00:00.000Z",
        mode: "increased_gravity",
      },
      {
        roundId: "rush",
        playerId: "p3",
        playerName: "Rush player",
        score: 30,
        completedAt: "2026-12-22T12:00:00.000Z",
        mode: "score_rush",
      },
    ]);
    const baseUrl = await setup(true, store);

    const queries = [
      { query: "", expectedName: "Classic player" },
      { query: "?limit=1", expectedName: "Classic player" },
      { query: "?mode=classic", expectedName: "Classic player" },
      { query: "?mode=classic&limit=1", expectedName: "Classic player" },
      { query: "?mode=increased_gravity", expectedName: "Fast player" },
      { query: "?mode=increased_gravity&limit=1", expectedName: "Fast player" },
      { query: "?mode=score_rush", expectedName: "Rush player" },
      { query: "?mode=score_rush&limit=1", expectedName: "Rush player" },
    ];

    for (const { query, expectedName } of queries) {
      const response = await fetch(`${baseUrl}/leaderboard.json${query}`);
      expect(response.status, query).toBe(200);
      const body = await response.json();
      expect(body.entries).toHaveLength(1);
      expect(body.entries[0].playerName).toBe(expectedName);
    }

    for (const mode of ["classic", "increased_gravity", "score_rush"]) {
      const response = await fetch(
        `${baseUrl}/leaderboard.json?mode=${mode}&limit=50`,
      );
      const body = await response.json();
      expect(
        body.entries.every((entry: LeaderboardEntry) => entry.mode === mode),
      ).toBe(true);
    }
  });

  it("returns an empty list for a supported mode without results", async () => {
    const baseUrl = await setup(true, new InMemoryScoreStore());
    const response = await fetch(`${baseUrl}/leaderboard.json?mode=score_rush`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ entries: [] });
  });

  it("rejects unknown, empty, and repeated modes with typed JSON", async () => {
    const baseUrl = await setup();
    const invalidModes = [
      "mode=unknown",
      "mode=",
      "mode=classic&mode=score_rush",
    ];
    const queries = invalidModes.flatMap((query) => [
      query,
      `${query}&limit=1`,
    ]);

    for (const query of queries) {
      const response = await fetch(`${baseUrl}/leaderboard.json?${query}`);
      expect(response.status, query).toBe(400);
      expect(response.headers.get("content-type"), query).toBe(
        "application/json; charset=utf-8",
      );
      expect(await response.json(), query).toEqual({
        error: { code: "BAD_REQUEST", message: "Invalid leaderboard mode." },
      });
    }
  });

  it("retains fifty scores per mode so a low Classic result cannot be displaced by Fast scores", async () => {
    const store = new InMemoryScoreStore();
    const fastScores = Array.from(
      { length: 50 },
      (_, index): CompletedRoundScore => ({
        roundId: `fast-round-${index}`,
        playerId: `fast-player-${index}`,
        playerName: `Fast ${index}`,
        score: 100_000 - index,
        completedAt: "2026-12-22T12:00:00.000Z",
        mode: "increased_gravity",
      }),
    );
    const classicScore: CompletedRoundScore = {
      roundId: "classic-round",
      playerId: "classic-player",
      playerName: "Classic player",
      score: 1,
      completedAt: "2026-12-22T12:00:00.000Z",
      mode: "classic",
    };

    await store.recordCompletedRound(fastScores);
    await store.recordCompletedRound([classicScore]);
    const stored = await store.readAll();
    expect(stored).toHaveLength(51);
    expect(
      stored.filter((entry) => entry.mode === "increased_gravity"),
    ).toHaveLength(50);
    expect(stored).toContainEqual(classicScore);
  });

  it("rejects malformed, out-of-range, fractional, and repeated limits with typed JSON", async () => {
    const baseUrl = await setup();
    const queries = [
      "limit=",
      "limit=0",
      "limit=51",
      "limit=-1",
      "limit=abc",
      "limit=1.5",
      "limit=1&limit=2",
    ];

    for (const query of queries) {
      const response = await fetch(`${baseUrl}/leaderboard.json?${query}`);
      expect(response.status, query).toBe(400);
      expect(response.headers.get("content-type"), query).toBe(
        "application/json; charset=utf-8",
      );
      expect(await response.json(), query).toEqual({
        error: { code: "BAD_REQUEST", message: "Invalid leaderboard limit." },
      });
    }
  });

  it("returns no more than the maximum of 50 entries", async () => {
    const entries = Array.from(
      { length: 55 },
      (_, index): CompletedRoundScore => ({
        roundId: `round-${index}`,
        playerId: `player-${index}`,
        playerName: `Player ${index}`,
        score: index,
        completedAt: "2026-12-22T12:00:00.000Z",
        mode: "classic",
      }),
    );
    const store: ScoreStore = {
      recordCompletedRound: async () => {},
      readAll: async () => entries,
      flush: async () => {},
    };
    const baseUrl = await setup(true, store);
    const response = await fetch(`${baseUrl}/leaderboard.json?limit=50`);

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.entries).toHaveLength(50);
    expect(body.entries[0].playerName).toBe("Player 54");
  });

  it("loads persisted results through a new server score-store instance", async () => {
    const scorePath = join(
      tmpdir(),
      `red-tetris-leaderboard-${randomUUID()}.json`,
    );
    scoreFilePath = scorePath;
    const persisted = new JsonScoreStore(scorePath);
    const result: CompletedRoundScore = {
      roundId: "persisted-round",
      playerId: "persisted-player",
      playerName: "Persisted Player",
      score: 2400,
      completedAt: "2026-12-22T20:00:00.000Z",
      mode: "classic",
    };
    await persisted.recordCompletedRound([result]);
    const baseUrl = await setup(true, new JsonScoreStore(scorePath));

    const response = await fetch(`${baseUrl}/leaderboard.json?limit=1`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      entries: [
        {
          playerName: "Persisted Player",
          score: 2400,
          completedAt: "2026-12-22T20:00:00.000Z",
          mode: "classic",
        },
      ],
    });
  });

  it("returns a generic server error when leaderboard storage fails", async () => {
    const failingStore: ScoreStore = {
      recordCompletedRound: async () => {},
      readAll: async () => {
        throw new Error("/private/scores/secret.json: permission denied");
      },
      flush: async () => {},
    };
    const baseUrl = await setup(true, failingStore);
    const response = await fetch(`${baseUrl}/leaderboard.json`);

    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toBe(
      "application/json; charset=utf-8",
    );
    expect(await response.json()).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "Unable to read the leaderboard.",
      },
    });
  });

  it("handles HEAD for the leaderboard without returning a body", async () => {
    const baseUrl = await setup();
    const response = await fetch(`${baseUrl}/leaderboard.json`, {
      method: "HEAD",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "application/json; charset=utf-8",
    );
    expect(await response.text()).toBe("");
  });
});
