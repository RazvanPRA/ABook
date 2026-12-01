import type { BookId } from '@/shared/domain';
import { bytesToBase64, utf8ByteLength } from '@/shared/utils';
import {
  BOOKS_DIR_NAME,
  PDF_EXTENSION,
  assertByteRange,
  type FileStore,
} from '../FileStore';

export type FileOperation = 'ensureDir' | 'copy' | 'remove' | 'writeText';

export interface FileCall {
  operation: FileOperation;
  path: string;
}

const ROOT = '/documents';
const CACHE = '/cache';
const parentOf = (path: string): string => path.slice(0, path.lastIndexOf('/'));
const isUnder = (path: string, dir: string): boolean =>
  path.startsWith(`${dir}/`);

/**
 * Test double for `FileStore`: files are byte arrays in a map. Records writes (for write-order
 * checks across both stores) and can fail the next write of an operation, to simulate a crash.
 */
export class InMemoryFileStore implements FileStore {
  readonly calls: FileCall[] = [];
  private readonly files = new Map<string, Uint8Array>();
  /** Files written as text (`writeText`), kept as strings: no encoder needed in tests. */
  private readonly texts = new Map<string, string>();
  private readonly dirs = new Set<string>([ROOT, CACHE]);
  private readonly pendingFailures = new Set<FileOperation>();

  /** Seeds a text file, e.g. a backup the user picks. */
  addText(path: string, text: string): void {
    this.dirs.add(parentOf(path));
    this.texts.set(path, text);
  }

  /** The content of a file written as text, for assertions; `undefined` when there is none. */
  textOf(path: string): string | undefined {
    return this.texts.get(path);
  }

  /** Seeds a file, e.g. the picked PDF the import copies from: its bytes, or a size (zero bytes). */
  addFile(path: string, content: number | Uint8Array): void {
    this.files.set(
      path,
      typeof content === 'number' ? new Uint8Array(content) : content,
    );
  }

  failNext(operation: FileOperation): void {
    this.pendingFailures.add(operation);
  }

  /** Paths of every file, sorted, for assertions. */
  filePaths(): string[] {
    return [...this.files.keys()].sort();
  }

  booksDir(): string {
    return `${ROOT}/${BOOKS_DIR_NAME}`;
  }

  bookPdfPath(id: BookId): string {
    return `${this.booksDir()}/${id}${PDF_EXTENSION}`;
  }

  async ensureDir(path: string) {
    this.record('ensureDir', path);
    for (let p = path; p.length > 0; p = parentOf(p)) {
      this.dirs.add(p);
    }
  }

  async copy(from: string, to: string) {
    this.record('copy', to);
    const content = this.files.get(from);
    const text = this.texts.get(from);
    const missing = content === undefined && text === undefined;
    if (missing || !this.dirs.has(parentOf(to))) {
      throw new Error(`ENOENT: ${missing ? from : parentOf(to)}`);
    }
    if (text === undefined) {
      this.files.set(to, content ?? new Uint8Array());
    } else {
      this.texts.set(to, text);
    }
  }

  async exists(path: string) {
    return this.files.has(path) || this.texts.has(path) || this.dirs.has(path);
  }

  async size(path: string) {
    const text = this.texts.get(path);
    return text === undefined
      ? (this.files.get(path)?.length ?? null)
      : utf8ByteLength(text);
  }

  async list(dir: string) {
    const children = [
      ...this.files.keys(),
      ...this.texts.keys(),
      ...this.dirs,
    ].filter(path => parentOf(path) === dir);
    return children.map(path => path.slice(dir.length + 1));
  }

  async remove(path: string) {
    this.record('remove', path);
    this.files.delete(path);
    this.texts.delete(path);
    [...this.texts.keys()]
      .filter(file => isUnder(file, path))
      .forEach(file => this.texts.delete(file));
    [...this.files.keys()]
      .filter(file => isUnder(file, path))
      .forEach(file => this.files.delete(file));
    [...this.dirs]
      .filter(dir => dir === path || isUnder(dir, path))
      .forEach(dir => this.dirs.delete(dir));
  }

  async readBase64(path: string, offset: number, length: number) {
    assertByteRange(offset, length);
    const content = this.files.get(path);
    if (content === undefined) {
      throw new Error(`ENOENT: ${path}`);
    }
    return bytesToBase64(content.subarray(offset, offset + length));
  }

  cacheDir(): string {
    return CACHE;
  }

  async writeText(path: string, text: string) {
    this.record('writeText', path);
    if (!this.dirs.has(parentOf(path))) {
      throw new Error(`ENOENT: ${parentOf(path)}`);
    }
    this.files.delete(path);
    this.texts.set(path, text);
  }

  async readText(path: string) {
    const text = this.texts.get(path);
    if (text === undefined) {
      throw new Error(`ENOENT: ${path}`);
    }
    return text;
  }

  private record(operation: FileOperation, path: string): void {
    this.calls.push({ operation, path });
    if (this.pendingFailures.delete(operation)) {
      throw new Error(`Simulated ${operation} failure`);
    }
  }
}
