import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const root = resolve(".");
const port = Number(process.argv[2] ?? 4173);

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
  const pathname = decodeURIComponent(url.pathname);
  const requested = normalize(join(root, pathname));
  const filePath = requested.startsWith(root) ? resolveFile(requested) : null;

  if (!filePath) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  response.writeHead(200, {
    "content-type": contentTypes[extname(filePath)] ?? "application/octet-stream"
  });
  createReadStream(filePath).pipe(response);
}).listen(port, () => {
  console.log(`Vysual demo running at http://localhost:${port}/examples/basic/`);
});

function resolveFile(pathname) {
  if (!existsSync(pathname)) return null;
  const stats = statSync(pathname);
  if (stats.isDirectory()) {
    const index = join(pathname, "index.html");
    return existsSync(index) ? index : null;
  }
  return stats.isFile() ? pathname : null;
}
