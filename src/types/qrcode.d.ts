// Types for the parts of the `qrcode` package this app uses (it ships none of its own).
declare module "qrcode" {
  export interface QRCodeToStringOptions {
    type?: "svg" | "utf8" | "terminal";
    errorCorrectionLevel?: "L" | "M" | "Q" | "H";
    margin?: number;
    width?: number;
    color?: { dark?: string; light?: string };
  }
  export function toString(text: string, options?: QRCodeToStringOptions): Promise<string>;
  /** The encoded symbol, used by tests to check what a code holds. */
  export function create(text: string, options?: { errorCorrectionLevel?: "L" | "M" | "Q" | "H" }): {
    version: number;
    segments: { mode: { id: string }; data: Uint8Array | string }[];
  };
  const QRCode: { toString: typeof toString; create: typeof create };
  export default QRCode;
}
