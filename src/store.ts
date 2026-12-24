// Local credential store: remembers mailboxes created through this MCP server so later calls
// need no address or token arguments. File mode 0600, directory 0700. Tokens are never printed in logs.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface StoredMailbox {
  address: string;
  bot_token: string;
  /** Human claim link (before approval). */
  claim_url?: string;
  created_at: string;
  label?: string;
}

interface StoreFile {
  version: 1;
  default?: string;
  mailboxes: Record<string, StoredMailbox>;
}

export class CredentialStore {
  private data: StoreFile = { version: 1, mailboxes: {} };
  private writable = true;
  readonly path: string;

  constructor(private readonly dir: string, private readonly persist: boolean) {
    this.path = join(dir, "credentials.json");
    this.load();
  }

  private load(): void {
    if (!this.persist || !existsSync(this.path)) return;
    try {
      const parsed = JSON.parse(readFileSync(this.path, "utf8")) as Partial<StoreFile>;
      if (parsed && typeof parsed === "object" && parsed.mailboxes && typeof parsed.mailboxes === "object") {
        this.data = { version: 1, mailboxes: parsed.mailboxes, ...(parsed.default ? { default: parsed.default } : {}) };
      }
    } catch {
      // Corrupt file: ignore, start empty. Never throw at startup.
    }
  }

  private save(): void {
    if (!this.persist || !this.writable) return;
    try {
      mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      const tmp = this.path + ".tmp";
      writeFileSync(tmp, JSON.stringify(this.data, null, 2), { mode: 0o600 });
      chmodSync(tmp, 0o600);
      renameSync(tmp, this.path);
    } catch {
      // Read-only home (containers, sandboxes): keep credentials in memory for this session.
      this.writable = false;
    }
  }

  get persisted(): boolean {
    return this.persist && this.writable;
  }

  put(m: StoredMailbox, makeDefault = true): void {
    const key = m.address.toLowerCase();
    this.data.mailboxes[key] = { ...m, address: key };
    if (makeDefault || !this.data.default) this.data.default = key;
    this.save();
  }

  get(address: string): StoredMailbox | undefined {
    return this.data.mailboxes[address.toLowerCase()];
  }

  updateToken(address: string, botToken: string): void {
    const m = this.get(address);
    if (m) { m.bot_token = botToken; this.save(); }
  }

  forget(address: string): boolean {
    const key = address.toLowerCase();
    if (!this.data.mailboxes[key]) return false;
    delete this.data.mailboxes[key];
    if (this.data.default === key) this.data.default = Object.keys(this.data.mailboxes)[0];
    this.save();
    return true;
  }

  defaultAddress(): string | undefined {
    return this.data.default && this.data.mailboxes[this.data.default] ? this.data.default : Object.keys(this.data.mailboxes)[0];
  }

  list(): StoredMailbox[] {
    return Object.values(this.data.mailboxes);
  }
}
