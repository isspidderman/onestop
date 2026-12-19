import "server-only";
import { Socket } from "node:net";

export type AllowedMime = "application/pdf" | "image/jpeg" | "image/png";
export type ScanResult = { status: "clean" | "infected" | "error" | "skipped"; detail?: string };

/** Real type from magic bytes. Filename and declared type are ignored. */
export function sniffMime(buf: Buffer): AllowedMime | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

const EICAR = "EICAR-STANDARD-ANTIVIRUS-TEST-FILE";
const PDF_ACTIVE = [/\/JavaScript\b/, /\/JS\s*[(<]/, /\/Launch\b/, /\/EmbeddedFile\b/, /\/RichMedia\b/, /\/XFA\b/];

/** Heuristic scanner for development. Not antivirus: production must use ClamAV. */
function basicScan(buf: Buffer, mime: string): ScanResult {
  const text = buf.toString("latin1");
  if (text.includes(EICAR)) return { status: "infected", detail: "EICAR test signature" };
  if (mime === "application/pdf") {
    const hit = PDF_ACTIVE.find((re) => re.test(text));
    if (hit) return { status: "infected", detail: `Active PDF content (${hit.source.replace(/\\[bs]|\\|\*|\[.*\]/g, "")})` };
  }
  return { status: "clean" };
}

function clamavScan(buf: Buffer): Promise<ScanResult> {
  const host = process.env.CLAMAV_HOST ?? "127.0.0.1";
  const port = Number(process.env.CLAMAV_PORT ?? 3310);
  return new Promise((resolve) => {
    const sock = new Socket();
    let out = "";
    const done = (r: ScanResult) => { sock.destroy(); resolve(r); };
    sock.setTimeout(30_000, () => done({ status: "error", detail: "ClamAV timeout" }));
    sock.on("error", (e) => done({ status: "error", detail: `ClamAV: ${e.message}` }));
    sock.on("data", (d) => (out += d.toString()));
    sock.on("end", () => {
      const reply = out.replace(/\0/g, "").trim();
      if (/OK$/.test(reply)) done({ status: "clean" });
      else if (/FOUND$/.test(reply)) done({ status: "infected", detail: reply.replace(/^stream:\s*/, "").replace(/\s*FOUND$/, "") });
      else done({ status: "error", detail: reply || "Empty ClamAV reply" });
    });
    sock.connect(port, host, () => {
      sock.write("zINSTREAM\0");
      const CHUNK = 64 * 1024;
      for (let i = 0; i < buf.length; i += CHUNK) {
        const part = buf.subarray(i, i + CHUNK);
        const len = Buffer.alloc(4);
        len.writeUInt32BE(part.length);
        sock.write(len);
        sock.write(part);
      }
      sock.write(Buffer.alloc(4));
    });
  });
}

export async function scanBuffer(buf: Buffer, mime: string): Promise<ScanResult> {
  // The heuristic checks always run, so EICAR and active PDFs are caught even if clamd misses them.
  const basic = basicScan(buf, mime);
  if (basic.status === "infected") return basic;
  if ((process.env.SCANNER ?? "basic") === "clamav") return clamavScan(buf);
  return basic;
}
