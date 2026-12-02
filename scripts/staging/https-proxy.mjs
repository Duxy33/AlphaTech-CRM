/**
 * Minimal HTTPS-terminating reverse proxy for the private staging instance.
 *
 * The Next.js server binds to loopback on an internal port; this proxy is the
 * only HTTPS listener. It forwards the original Host header so the application's
 * same-origin checks keep working, and adds standard forwarded headers.
 *
 * Usage:
 *   node scripts/staging/https-proxy.mjs <targetPort> <listenPort> <certPath> <keyPath>
 */
import https from "node:https";
import http from "node:http";
import { readFileSync } from "node:fs";

const [targetPort, listenPort, certPath, keyPath] = process.argv.slice(2).map(String);
if (!targetPort || !listenPort || !certPath || !keyPath) {
  console.error("usage: https-proxy.mjs <targetPort> <listenPort> <certPath> <keyPath>");
  process.exit(1);
}

const server = https.createServer(
  { cert: readFileSync(certPath), key: readFileSync(keyPath) },
  (req, res) => {
    const headers = {
      ...req.headers,
      "x-forwarded-proto": "https",
      "x-forwarded-for": req.socket.remoteAddress ?? "",
    };
    const upstream = http.request(
      { host: "127.0.0.1", port: Number(targetPort), method: req.method, path: req.url, headers },
      (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
        upstreamRes.pipe(res);
      }
    );
    upstream.on("error", (error) => {
      console.error("staging proxy upstream error:", error.message);
      if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain" });
      res.end("Bad gateway");
    });
    req.pipe(upstream);
  }
);

server.listen(Number(listenPort), "127.0.0.1", () => {
  console.log(`staging https proxy listening on https://127.0.0.1:${listenPort} -> 127.0.0.1:${targetPort}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
