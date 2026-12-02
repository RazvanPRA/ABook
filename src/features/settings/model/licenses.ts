/** A notice shipped in assets/licenses/ (the generated `NOTICES`); its title is in ro.json. */
export type NoticeId = 'voices' | 'inter' | 'spaceGrotesk';

export interface Notice {
  id: NoticeId;
  /** English, as written by the licensor. */
  text: string;
}

/** A direct dependency of the app (the generated `LIBRARIES`). */
export interface LibraryLicense {
  name: string;
  version: string;
  /** The SPDX id from its package.json. */
  license: string;
  /** Its licence file; `null` when the package ships none. */
  text: string | null;
}
