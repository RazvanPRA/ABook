/** A file of the app, handed to another app through the system share sheet. */
export interface SharedFile {
  /** Absolute path, without `file://`. */
  readonly path: string;
  readonly mimeType: string;
  /** Already translated title of the share sheet. */
  readonly title: string;
}

/** The system share sheet (M7 decision 13: sharing stays outside storage). */
export interface FileSharer {
  /** Resolves once the sheet is closed, shared or not; rejects only when it can't open. */
  share(file: SharedFile): Promise<void>;
}
