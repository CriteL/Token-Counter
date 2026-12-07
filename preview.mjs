import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { Dashboard } from "./plugins/codex-token-usage/dashboard.mjs";

const loopback = "127.0.0.1";
const routes = new Map([["/", "overview"], ["/overview", "overview"], ["/trends", "trends"],
  ["/conversation", "conversation"], ["/appearance", "appearance"]]);

export function createPreview(dashboard = new Dashboard(), { mobileUser } = {}) {
  if (mobileUser !== undefined && !/^[^\s,@]+@[^\s,@]+$/.test(mobileUser)) {
    throw new Error("--mobile-user must match a Tailscale login");
  }
  const timeZone = mobileUser ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined;
  const server = createServer(async (request, response) => {
    const host = loopback + ":" + server.address().port;
    // Serve replaces client-supplied identity headers. The backend must stay on loopback.
    const allowed = mobileUser
      ? request.socket.remoteAddress === loopback && request.headers["tailscale-user-login"] === mobileUser
      : request.headers.host === host;
    response.setHeader("Cache-Control", "no-store");
    if (!allowed || request.method !== "GET") {
      response.writeHead(403).end();
      return;
    }
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
    try {
      const url = new URL(request.url, "http://" + host);
      if (routes.has(url.pathname)) {
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
          .end(await dashboard.render(routes.get(url.pathname), "", true, timeZone));
      } else if (url.pathname === "/usage" && request.headers["x-token-usage-preview"] === "local") {
        const args = Object.fromEntries(url.searchParams);
        for (const name of ["offset", "historyOffset", "range", "turnOffset"]) args[name] = Number(args[name] || 0);
        args.choices = args.choices === "true";
        if (timeZone) args.timeZone = timeZone;
        const data = await dashboard.data(args);
        response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(data));
      } else {
        response.writeHead(404).end();
      }
    } catch {
      response.writeHead(500).end("Usage unavailable");
    }
  });
  return server;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: {
    "codex-dir": { type: "string" }, port: { type: "string" }, "mobile-user": { type: "string" },
  } });
  const mobileUser = values["mobile-user"];
  const port = Number(values.port ?? (mobileUser ? 8787 : 0));
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Invalid port");
  const server = createPreview(new Dashboard({ root: values["codex-dir"] }), { mobileUser });
  server.listen(port, loopback, () => {
    const address = "http://" + loopback + ":" + server.address().port;
    console.log(mobileUser ? `Tailscale Serve target: ${address}` : address + "/overview");
  });
}
