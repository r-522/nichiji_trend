// server.mjs — a tiny, zero-dependency static file server.
//
// Serves the app root so that public/index.html can import ../src/*.js as ES
// modules. Run with:  node server.mjs   (or: npm start), then open the URL.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PORT = process.env.PORT || 8080;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

const server = createServer(async (req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    // Redirect root to /public/ so relative imports resolve against that base
    // (index.html loads ./styles.css and ../src/*.js).
    if (urlPath === "/") {
      res.writeHead(302, { location: "/public/" });
      res.end();
      return;
    }
    if (urlPath === "/public" || urlPath === "/public/") urlPath = "/public/index.html";
    if (urlPath === "/favicon.ico") {
      res.writeHead(204).end();
      return;
    }

    // Prevent path traversal outside ROOT.
    const filePath = normalize(join(ROOT, urlPath));
    if (!filePath.startsWith(ROOT)) {
      res.writeHead(403).end("Forbidden");
      return;
    }

    const data = await readFile(filePath);
    res.writeHead(200, { "content-type": MIME[extname(filePath)] || "application/octet-stream" });
    res.end(data);
  } catch (err) {
    if (err.code === "ENOENT") res.writeHead(404).end("Not found");
    else {
      res.writeHead(500).end("Server error");
      console.error(err);
    }
  }
});

server.listen(PORT, () => {
  console.log(`WebMCP Task Board running at  http://localhost:${PORT}/`);
});
