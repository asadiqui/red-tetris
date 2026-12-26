import { readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  LeaderboardEntry,
  LeaderboardErrorResponse,
  LeaderboardResponse,
} from "@red-tetris/shared";
import {
  compareLeaderboardScores,
  type ScoreStore,
} from "./bonus/score-store.js";

const CONTENT_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const SECURITY_HEADERS = {
  "content-security-policy":
    "default-src 'self'; connect-src 'self' ws: wss:; font-src 'self' data:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

const send = (
  response: ServerResponse,
  status: number,
  body: string,
  contentType = "text/plain; charset=utf-8",
) => {
  response.writeHead(status, {
    "content-type": contentType,
    "cache-control": "no-store",
    ...SECURITY_HEADERS,
  });
  response.end(body);
};

const sendJson = (
  response: ServerResponse,
  status: number,
  body: LeaderboardResponse | LeaderboardErrorResponse,
  headOnly: boolean,
) => {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...SECURITY_HEADERS,
  });
  response.end(headOnly ? undefined : JSON.stringify(body));
};

const decodeSegments = (pathname: string): string[] => {
  return pathname
    .split("/")
    .slice(1)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });
};

async function readBuildFile(buildDirectory: string, fileSegments: string[]) {
  if (
    fileSegments.length === 0 ||
    fileSegments.some(
      (segment) =>
        segment.length === 0 ||
        segment.startsWith(".") ||
        segment === ".." ||
        segment === "node_modules" ||
        /[\\/]/.test(segment),
    )
  )
    return undefined;

  const requestedPath = resolve(buildDirectory, ...fileSegments);
  const buildRoot = await realpath(buildDirectory).catch(() => undefined);
  if (!buildRoot) return undefined;
  const realFile = await realpath(requestedPath).catch(() => undefined);
  if (!realFile) return undefined;
  const pathFromRoot = relative(buildRoot, realFile);
  if (
    pathFromRoot === ".." ||
    pathFromRoot.startsWith(`..${sep}`) ||
    isAbsolute(pathFromRoot)
  )
    return undefined;
  if (realFile.endsWith(".map")) return undefined;

  const fileStat = await stat(realFile).catch(() => undefined);
  if (!fileStat?.isFile()) return undefined;
  const fileName = fileSegments.at(-1)!;
  const body = await readFile(realFile).catch(() => undefined);
  if (!body) return undefined;
  return {
    body,
    extension: fileName.slice(fileName.lastIndexOf(".")).toLowerCase(),
  };
}

async function serveBuildFile(
  response: ServerResponse,
  buildDirectory: string,
  segments: string[],
  headOnly: boolean,
) {
  const file = await readBuildFile(buildDirectory, segments);
  if (!file) return false;
  response.writeHead(200, {
    "content-type": CONTENT_TYPES[file.extension] ?? "application/octet-stream",
    "content-length": file.body.byteLength,
    "cache-control": "no-store",
    ...SECURITY_HEADERS,
  });
  response.end(headOnly ? undefined : file.body);
  return true;
}

export function createHttpHandler(
  buildDirectory: string,
  scoreStore: ScoreStore,
) {
  return async (request: IncomingMessage, response: ServerResponse) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, {
        allow: "GET, HEAD",
        "content-type": "text/plain; charset=utf-8",
        ...SECURITY_HEADERS,
      });
      response.end("Method not allowed");
      return;
    }

    let parsedUrl: URL;
    try {
      const requestTarget = request.url ?? "/";
      parsedUrl = requestTarget.startsWith("/")
        ? new URL(`http://localhost${requestTarget}`)
        : new URL(requestTarget, "http://localhost");
    } catch {
      send(response, 400, "Bad request");
      return;
    }
    const pathname = parsedUrl.pathname;

    if (pathname === "/health") {
      send(
        response,
        200,
        JSON.stringify({ ok: true }),
        "application/json; charset=utf-8",
      );
      return;
    }

    if (pathname === "/leaderboard.json") {
      const headOnly = request.method === "HEAD";
      const limitValues = parsedUrl.searchParams.getAll("limit");
      const modeValues = parsedUrl.searchParams.getAll("mode");
      let mode = "classic";
      if (modeValues.length > 1) {
        sendJson(
          response,
          400,
          {
            error: {
              code: "BAD_REQUEST",
              message: "Invalid leaderboard mode.",
            },
          },
          headOnly,
        );
        return;
      }
      if (modeValues.length === 1) {
        mode = modeValues[0]!;
      }
      if (
        mode !== "classic" &&
        mode !== "increased_gravity" &&
        mode !== "score_rush"
      ) {
        sendJson(
          response,
          400,
          {
            error: {
              code: "BAD_REQUEST",
              message: "Invalid leaderboard mode.",
            },
          },
          headOnly,
        );
        return;
      }

      let limit = 10;
      if (limitValues.length > 1) {
        sendJson(
          response,
          400,
          {
            error: {
              code: "BAD_REQUEST",
              message: "Invalid leaderboard limit.",
            },
          },
          headOnly,
        );
        return;
      }
      if (limitValues.length === 1) {
        const rawLimit = limitValues[0]!;
        if (!/^\d+$/.test(rawLimit)) {
          sendJson(
            response,
            400,
            {
              error: {
                code: "BAD_REQUEST",
                message: "Invalid leaderboard limit.",
              },
            },
            headOnly,
          );
          return;
        }
        limit = Number(rawLimit);
      }
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
        sendJson(
          response,
          400,
          {
            error: {
              code: "BAD_REQUEST",
              message: "Invalid leaderboard limit.",
            },
          },
          headOnly,
        );
        return;
      }

      try {
        const storedEntries = await scoreStore.readAll();
        const entries: LeaderboardEntry[] = [...storedEntries]
          .filter((entry) => entry.mode === mode)
          .sort(compareLeaderboardScores)
          .slice(0, limit)
          .map(({ playerName, score, completedAt, mode }) => ({
            playerName,
            score,
            completedAt,
            mode,
          }));
        sendJson(response, 200, { entries }, headOnly);
      } catch {
        sendJson(
          response,
          500,
          {
            error: {
              code: "INTERNAL_ERROR",
              message: "Unable to read the leaderboard.",
            },
          },
          headOnly,
        );
      }
      return;
    }

    const segments = decodeSegments(pathname);
    const headOnly = request.method === "HEAD";
    const fileSegments =
      segments.at(-1) === "" ? segments.slice(0, -1) : segments;
    if (
      pathname !== "/" &&
      (await serveBuildFile(response, buildDirectory, fileSegments, headOnly))
    )
      return;

    const finalSegment = fileSegments.at(-1) ?? "";
    const extension = finalSegment
      .slice(finalSegment.lastIndexOf("."))
      .toLowerCase();
    if (CONTENT_TYPES[extension] !== undefined || extension === ".map") {
      send(response, 404, "Not found");
      return;
    }

    if (
      await serveBuildFile(response, buildDirectory, ["index.html"], headOnly)
    ) {
      return;
    }

    send(response, 503, "Client build is unavailable");
  };
}
