// Minimal types for the tests that read the SQLite file directly (no @types package needed).
declare module "better-sqlite3" {
  interface Statement { get(...params: unknown[]): unknown; all(...params: unknown[]): unknown[]; run(...params: unknown[]): unknown }
  class Database {
    constructor(file: string, opts?: { readonly?: boolean });
    prepare(sql: string): Statement;
    close(): void;
  }
  export default Database;
}
