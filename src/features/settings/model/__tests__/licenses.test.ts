/**
 * @jest-environment node
 */
/// <reference types="node" />
import fs from 'fs';

import * as builder from '../../../../../scripts/build-licenses';
import {
  LIBRARIES,
  LICENSES_SOURCE_HASH,
  NOTICES,
} from '../generated/licenses';

const packageJson = JSON.parse(
  fs.readFileSync(`${__dirname}/../../../../../package.json`, 'utf8'),
) as { dependencies: Record<string, string> };

describe('the generated licences (M8 step 11)', () => {
  it('are up to date with their sources (run `npm run licenses` if this fails)', () => {
    expect(fs.existsSync(builder.OUTPUT)).toBe(true);
    expect(LICENSES_SOURCE_HASH).toBe(builder.sourceHash());
  });

  it('hold every file of assets/licenses/, in page order', () => {
    expect(NOTICES.map(notice => notice.id)).toEqual(
      Object.keys(builder.NOTICE_FILES),
    );
    expect(NOTICES.every(notice => notice.text.length > 0)).toBe(true);
  });

  it('list every direct dependency, at its installed version', () => {
    expect(LIBRARIES.map(library => library.name)).toEqual(
      Object.keys(packageJson.dependencies).sort(),
    );
    for (const library of LIBRARIES) {
      expect(packageJson.dependencies[library.name]).toBe(library.version);
      expect(library.license).not.toBe('UNKNOWN');
    }
  });

  it('carry the licence texts, pdf.js included', () => {
    const pdfjs = LIBRARIES.find(library => library.name === 'pdfjs-dist');
    expect(pdfjs).toMatchObject({ license: 'Apache-2.0' });
    expect(pdfjs?.text).toContain('Apache License');
    const missing = LIBRARIES.filter(library => library.text === null);
    expect(missing.map(library => library.name)).toEqual([
      '@react-native-async-storage/async-storage',
    ]);
  });

  it('join the lines of a paragraph again, for a narrow screen', () => {
    const react = LIBRARIES.find(library => library.name === 'react');
    expect(react?.text).toContain('OTHER DEALINGS IN THE SOFTWARE.');
    expect(react?.text).toContain(
      'Permission is hereby granted, free of charge, to any person obtaining a copy of this software',
    );
    const pdfjs = LIBRARIES.find(library => library.name === 'pdfjs-dist');
    // A numbered clause keeps its own line, and its hanging indent joins it
    expect(pdfjs?.text).toMatch(
      /\n2\. Grant of Copyright License\. Subject to the terms and conditions of this License,/,
    );
    const inter = NOTICES.find(notice => notice.id === 'inter');
    // A heading keeps its own line over its paragraph
    expect(inter?.text).toContain(
      '\nPREAMBLE\nThe goals of the Open Font License',
    );
  });

  it('warn that the Piper voice is for research use only', () => {
    const voices = NOTICES.find(notice => notice.id === 'voices');
    expect(voices?.text).toContain('research use only');
    expect(voices?.text).toContain('GNU General Public License v3.0');
  });
});
