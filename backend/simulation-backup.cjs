"use strict";
const {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} = require("node:crypto");
const { gzipSync, gunzipSync } = require("node:zlib");
const header = Buffer.from("MPTEMU-SIM-1:");
const limit = 16 * 1024 * 1024;
function backupCodec(secret) {
  if (!secret) return null;
  if (!/^[a-f0-9]{64}$/i.test(secret))
    throw Error("Invalid SIMULATION_BACKUP_KEY");
  const key = Buffer.from(secret, "hex");
  function pack(state, ledger, at) {
    const data = Buffer.from(JSON.stringify({ state, ledger, at }));
    if (data.length > limit)
      throw Error("Ukuran cadangan melewati batas 16 MiB.");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(header);
    const body = Buffer.concat([cipher.update(gzipSync(data)), cipher.final()]);
    return Buffer.concat([header, iv, cipher.getAuthTag(), body]).toString(
      "base64",
    );
  }
  function unpack(text) {
    try {
      if (typeof text !== "string") throw Error();
      const buf = Buffer.from(text, "base64");
      const start = header.length;
      if (
        !buf.subarray(0, start).equals(header) ||
        buf.toString("base64") !== text
      )
        throw Error();
      const cipher = createDecipheriv(
        "aes-256-gcm",
        key,
        buf.subarray(start, start + 12),
      );
      cipher.setAAD(header);
      cipher.setAuthTag(buf.subarray(start + 12, start + 28));
      const data = Buffer.concat([
        cipher.update(buf.subarray(start + 28)),
        cipher.final(),
      ]);
      const snapshot = JSON.parse(gunzipSync(data, { maxOutputLength: limit }));
      if (
        !Array.isArray(snapshot.ledger) ||
        !snapshot.state.users.some((u) => u.role === "admin") ||
        ![1, 2].includes(snapshot.state.workbookVersion)
      )
        throw Error();
      return snapshot;
    } catch {
      throw Error("Cadangan rusak atau kunci server tidak cocok.");
    }
  }
  return { pack, unpack };
}
module.exports = { backupCodec };
