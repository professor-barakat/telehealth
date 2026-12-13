import { describe, expect, it, vi } from "vitest";

// Route handlers call next/server's connection(), which needs a real request scope.
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => undefined }));
import os from "node:os";
import path from "node:path";
import { mkdtempSync } from "node:fs";
import { presignGet, signHeaders, uriEncode, EMPTY_SHA256 } from "@/lib/sigv4";
import { LocalStore, S3Store, storeFromEnv, verifyLocalLink } from "@/server/storage";
import { GET as fileRoute } from "@/app/api/files/[token]/route";

// The worked examples from the AWS S3 documentation ("Signature Version 4: examples").
const aws = { accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", region: "us-east-1" };
const awsNow = new Date("2013-05-24T00:00:00Z");

describe("SigV4 signing (T-007)", () => {
  it("matches the AWS example for a presigned GET", () => {
    const url = presignGet(aws, "https://examplebucket.s3.amazonaws.com/test.txt", { expiresIn: 86400, now: awsNow });
    expect(url).toContain("X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
  });

  it("matches the AWS example for a GET with a Range header", () => {
    const h = signHeaders(aws, { method: "GET", url: "https://examplebucket.s3.amazonaws.com/test.txt", headers: { Range: "bytes=0-9" }, payloadHash: EMPTY_SHA256, now: awsNow });
    expect(h.authorization).toBe(
      "AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41"
    );
  });

  it("encodes keys the way S3 expects", () => {
    expect(uriEncode("2026-12/a b+c.pdf", true)).toBe("2026-12/a%20b%2Bc.pdf");
    expect(uriEncode("تحليل.pdf")).toBe("%D8%AA%D8%AD%D9%84%D9%8A%D9%84.pdf");
  });
});

describe("S3 store", () => {
  const cfg = { ...aws, endpoint: "http://minio:9000", bucket: "telehealth", pathStyle: true };

  it("signs uploads, asks the bucket to encrypt them, and reads them back", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(init.method === "GET" ? "hello" : null, { status: 200 });
    }) as unknown as typeof fetch;
    const s3 = new S3Store(cfg, fake);
    await s3.put("2026-12/x.pdf", Buffer.from("hello"), "application/pdf");
    expect(calls[0].url).toBe("http://minio:9000/telehealth/2026-12/x.pdf");
    const h = calls[0].init.headers as Record<string, string>;
    expect(h.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/\d{8}\/us-east-1\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date;x-amz-server-side-encryption, Signature=[0-9a-f]{64}$/);
    expect(h["x-amz-server-side-encryption"]).toBe("AES256");
    expect((await s3.get("2026-12/x.pdf")).toString()).toBe("hello");
  });

  it("uses the bucket name in the host unless path style is asked for", () => {
    const s3 = new S3Store({ ...cfg, endpoint: "https://s3.eu-central-1.amazonaws.com", pathStyle: false });
    expect(s3.objectUrl("a/b.pdf")).toBe("https://telehealth.s3.eu-central-1.amazonaws.com/a/b.pdf");
    const link = s3.signedUrl("a/b.pdf", { expiresIn: 300, fileName: "cbc.pdf", contentType: "application/pdf" });
    expect(link).toMatch(/X-Amz-Expires=300/);
    expect(link).toMatch(/response-content-disposition=inline/);
  });

  it("refuses to start with half a configuration, and refuses paths that climb out", () => {
    expect(() => storeFromEnv({ STORAGE_DRIVER: "s3", S3_ENDPOINT: "http://minio:9000" } as unknown as NodeJS.ProcessEnv)).toThrow(/S3_BUCKET/);
    expect(() => new S3Store(cfg).objectUrl("../secret")).toThrow();
  });
});

describe("local store signed links", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "th-store-"));
  const store = new LocalStore(dir);

  it("works until it expires, and not after", () => {
    const now = new Date("2026-12-13T10:00:00Z");
    const url = new URL(store.signedUrl("2026-12/a.pdf", { expiresIn: 300, fileName: "a.pdf", contentType: "application/pdf", now }), "http://x");
    const token = url.pathname.split("/").pop()!;
    expect(verifyLocalLink(token, url.searchParams.get("exp"), url.searchParams.get("sig"), now).key).toBe("2026-12/a.pdf");
    expect(() => verifyLocalLink(token, url.searchParams.get("exp"), url.searchParams.get("sig"), new Date("2026-12-13T10:06:00Z"))).toThrow(/expired/);
  });

  it("can't be pointed at another file or given more time", () => {
    const url = new URL(store.signedUrl("2026-12/a.pdf", { expiresIn: 300, fileName: "a.pdf", contentType: "application/pdf" }), "http://x");
    const exp = url.searchParams.get("exp")!;
    const sig = url.searchParams.get("sig")!;
    const other = Buffer.from(JSON.stringify({ k: "2026-12/b.pdf", n: "a.pdf", t: "application/pdf" })).toString("base64url");
    expect(() => verifyLocalLink(other, exp, sig)).toThrow();
    expect(() => verifyLocalLink(url.pathname.split("/").pop()!, String(Number(exp) + 3600), sig)).toThrow();
  });

  it("serves the file through the public route only with a valid link", async () => {
    const def = new LocalStore(path.resolve(process.env.UPLOAD_DIR || "./uploads"));
    await def.put("test-links/hello.txt", Buffer.from("results"), "text/plain");
    const link = def.signedUrl("test-links/hello.txt", { expiresIn: 60, fileName: "hello.txt", contentType: "text/plain" });
    const token = link.split("/").pop()!.split("?")[0];
    const good = await fileRoute(new Request(`http://localhost${link}`), { params: Promise.resolve({ token }) });
    expect(good.status).toBe(200);
    expect(await good.text()).toBe("results");
    const bad = await fileRoute(new Request(`http://localhost/api/files/${token}?exp=1&sig=x`), { params: Promise.resolve({ token }) });
    expect(bad.status).toBe(403);
    await def.remove("test-links/hello.txt");
  });
});
