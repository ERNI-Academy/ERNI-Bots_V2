// Sends every request to the same path and query on TARGET_URL. Deployed to the
// old App Service address when the game moves, so existing links keep working.
// Temporary (302) and never cached, so switching back takes effect at once.
const http = require("node:http");

const target = (process.env.TARGET_URL || "").replace(/\/+$/, "");
const port = Number(process.env.PORT || 8080);

if (!/^https:\/\/[^/]+$/.test(target)) {
  console.error("TARGET_URL must be an https origin, such as https://example.com");
  process.exit(1);
}

http
  .createServer((req, res) => {
    res.writeHead(302, { Location: target + req.url, "Cache-Control": "no-store" });
    res.end();
  })
  .listen(port, () => console.log(`Redirecting to ${target} on port ${port}`));
