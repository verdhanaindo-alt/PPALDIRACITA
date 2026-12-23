"use strict";
const { createServer } = require("node:http");
function handler(db) {
  return async (req, res) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const send = (status, data) => {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    };
    try {
      const url = new URL(req.url, "http://localhost");
      if (await require("./auth-routes.cjs").route(db, req, url, send)) return;
      if (await require("./checkout-routes.cjs").route(db, req, url, send))
        return;
      if (await require("./order-routes.cjs").route(db, req, url, send)) return;
      if (await require("./settlement-routes.cjs").route(db, req, url, send))
        return;
      if (await require("./receipt-routes.cjs").route(db, req, url, send))
        return;
      if (await require("./payment-routes.cjs").route(db, req, url, send))
        return;
      if (await require("./topup-routes.cjs").route(db, req, url, send)) return;
      if (await require("./wallet-routes.cjs").route(db, req, url, send))
        return;
      if (await require("./operations-routes.cjs").route(db, req, url, send))
        return;
      if (await require("./catalog-routes.cjs").route(db, req, url, send))
        return;
      if (req.method !== "GET")
        return send(405, { error: "method_not_allowed" });
      if (url.pathname === "/api/health") {
        await db.execute("SELECT 1");
        return send(200, { database: "available" });
      }
      if (url.pathname !== "/api/catalog")
        return send(404, { error: "not_found" });
      const q = url.searchParams.get("q") || "";
      const page = url.searchParams.get("page") || "1";
      if (q.length > 100 || !/^\d{1,5}$/.test(page) || Number(page) < 1)
        return send(400, { error: "invalid_query" });
      const [rows] = await db.execute(
        "SELECT sku, name, sale_price FROM products WHERE LOCATE(?,name)>0 OR LOCATE(?,sku)>0 ORDER BY id LIMIT 50 OFFSET " +
          (Number(page) - 1) * 50,
        [q, q],
      );
      return send(200, { items: rows, page: Number(page) });
    } catch (e) {
      if (
        ["invalid_body", "invalid_password", "invalid_seller"].includes(
          e.message,
        )
      )
        return send(400, { error: e.message });
      return send(503, { error: "service_unavailable" });
    }
  };
}
module.exports = { handler };
if (require.main === module) {
  const configured = Boolean(process.env.DATABASE_URL || process.env.MYSQL_URL);
  const db = configured ? require("./db.cjs").pool() : null;
  const { gateway } = require("./gateway.cjs");
  const site = gateway(db ? handler(db) : null, {
    mode: configured ? "mysql" : "demo",
  });
  const sim = require("./simulation.cjs").simulation(
    process.env.SIMULATION_DB ||
      require("node:path").join(__dirname, "simulation.sqlite"),
  );
  setInterval(() => sim.transact({ action: "public" }), 3600000).unref();
  createServer((req, res) =>
    (req.url === "/simulation" || (req.method === "GET" && req.url.split("?")[0] === "/api/site")) ? sim.route(req, res) : site(req, res),
  ).listen(Number(process.env.PORT || 3000), "0.0.0.0");
}
