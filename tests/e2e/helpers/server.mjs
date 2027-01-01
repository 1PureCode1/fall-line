import { once } from "node:events";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";

const CONTENT_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".gif", "image/gif"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".map", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".txt", "text/plain; charset=utf-8"],
  [".webp", "image/webp"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
]);

function contentTypeFor(filePath) {
  return CONTENT_TYPES.get(extname(filePath).toLowerCase()) ?? "application/octet-stream";
}

async function fileAt(filePath) {
  const info = await stat(filePath).catch(() => null);
  if (info?.isFile()) {
    return filePath;
  }
  if (info?.isDirectory()) {
    const indexPath = join(filePath, "index.html");
    const indexInfo = await stat(indexPath).catch(() => null);
    if (indexInfo?.isFile()) {
      return indexPath;
    }
  }
  return null;
}

/**
 * Serve the production build from dist/ on an ephemeral localhost port.
 *
 * Vite is configured with base "./", so the app is hosted at the root of this
 * server and all of its asset URLs stay relative to that root. Unknown document
 * routes fall back to index.html; requests for missing assets still return 404.
 */
export async function startStaticServer(distDirectory) {
  const root = resolve(distDirectory);
  const indexHtml = join(root, "index.html");
  const indexInfo = await stat(indexHtml).catch(() => null);
  if (!indexInfo?.isFile()) {
    throw new Error(
      `No production build found at ${indexHtml}. Run "npm run build" before the E2E tests.`,
    );
  }

  const server = createServer(async (request, response) => {
    const send = (status, body = "", headers = {}) => {
      response.writeHead(status, {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        ...headers,
      });
      response.end(request.method === "HEAD" ? undefined : body);
    };

    if (request.method !== "GET" && request.method !== "HEAD") {
      send(405, "Method not allowed\n", { Allow: "GET, HEAD" });
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
    } catch {
      send(400, "Bad request\n");
      return;
    }

    const requestedPath = resolve(root, pathname.replace(/^\/+/, ""));
    if (requestedPath !== root && !requestedPath.startsWith(`${root}${sep}`)) {
      send(403, "Forbidden\n");
      return;
    }

    let filePath = await fileAt(requestedPath);
    if (filePath === null) {
      const acceptsHtml = (request.headers.accept ?? "").includes("text/html");
      const looksLikeAsset = extname(pathname) !== "" && extname(pathname) !== ".html";
      if (acceptsHtml && !looksLikeAsset) {
        filePath = indexHtml;
      } else {
        send(404, "Not found\n");
        return;
      }
    }

    try {
      const body = await readFile(filePath);
      send(200, body, {
        "Content-Type": contentTypeFor(filePath),
        "Content-Length": String(body.byteLength),
      });
    } catch {
      send(500, "Internal server error\n");
    }
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") {
    server.close();
    throw new Error("The E2E static server did not bind a TCP port.");
  }

  let closing;
  const close = () => {
    if (closing === undefined) {
      closing = new Promise((resolveClose, rejectClose) => {
        server.close((error) => (error ? rejectClose(error) : resolveClose()));
        // Browser keep-alive sockets would otherwise make close() wait for the
        // default timeout. Teardown happens after every page has been closed.
        server.closeAllConnections?.();
      });
    }
    return closing;
  };

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    root,
    close,
  };
}
