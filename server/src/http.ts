import { readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";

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

const send = (
  response: ServerResponse,
  status: number,
  body: string,
  contentType = "text/plain; charset=utf-8",
) => {
  response.writeHead(status, {
    "content-type": contentType,
    "cache-control": "no-store",
  });
  response.end(body);
};

const decodeSegments = (pathname: string): string[] | undefined => {
  try {
    return pathname
      .split("/")
      .slice(1)
      .map((segment) => decodeURIComponent(segment));
  } catch {
    return undefined;
  }
};

const isValidRouteValue = (value: string | undefined): value is string => {
  const normalized = value?.trim();
  return (
    normalized !== undefined &&
    normalized.length > 0 &&
    normalized.length <= 64 &&
    !/[\u0000-\u001f\u007f]/.test(normalized) &&
    !/[\\/]/.test(normalized)
  );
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
    "x-content-type-options": "nosniff",
  });
  response.end(headOnly ? undefined : file.body);
  return true;
}

export function createHttpHandler(buildDirectory: string) {
  return async (request: IncomingMessage, response: ServerResponse) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, {
        allow: "GET, HEAD",
        "content-type": "text/plain; charset=utf-8",
      });
      response.end("Method not allowed");
      return;
    }

    let pathname: string;
    try {
      const requestTarget = request.url ?? "/";
      pathname = requestTarget.startsWith("/")
        ? new URL(`http://localhost${requestTarget}`).pathname
        : new URL(requestTarget, "http://localhost").pathname;
    } catch {
      send(response, 400, "Bad request");
      return;
    }

    if (pathname === "/health") {
      send(
        response,
        200,
        JSON.stringify({ ok: true }),
        "application/json; charset=utf-8",
      );
      return;
    }

    const segments = decodeSegments(pathname);
    if (!segments) {
      send(response, 400, "Bad request");
      return;
    }

    const headOnly = request.method === "HEAD";
    const fileSegments =
      segments.at(-1) === "" ? segments.slice(0, -1) : segments;
    if (
      pathname !== "/" &&
      (await serveBuildFile(response, buildDirectory, fileSegments, headOnly))
    )
      return;

    const finalSegment = fileSegments.at(-1) ?? "";
    const looksLikeAsset =
      finalSegment.includes(".") || fileSegments[0] === "assets";
    if (looksLikeAsset) {
      send(response, 404, "Not found");
      return;
    }

    if (
      pathname === "/" ||
      (fileSegments.length === 2 &&
        isValidRouteValue(fileSegments[0]) &&
        isValidRouteValue(fileSegments[1]))
    ) {
      if (
        await serveBuildFile(response, buildDirectory, ["index.html"], headOnly)
      )
        return;
      send(response, 503, "Client build is unavailable");
      return;
    }

    send(response, 404, "Not found");
  };
}
