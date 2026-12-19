import { describe, expect, it } from "vitest";
import { decrypt, encrypt, hashPassword, randomToken, sha256, verifyPassword } from "@/server/crypto";

describe("crypto", () => {
  it("generates URL-safe, unique tokens", () => {
    const a = randomToken(24);
    const b = randomToken(24);
    expect(a).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(a).not.toBe(b);
  });

  it("hashes and verifies passwords; rejects wrong ones", async () => {
    const h = await hashPassword("correct horse battery");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });

  it("round-trips encryption and detects tampering", () => {
    const enc = encrypt("secret-token");
    expect(enc).not.toContain("secret-token");
    expect(decrypt(enc)).toBe("secret-token");
    const parts = enc.split(".");
    parts[2] = Buffer.from("tampered").toString("base64url");
    expect(() => decrypt(parts.join("."))).toThrow();
  });

  it("sha256 is deterministic hex", () => {
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
