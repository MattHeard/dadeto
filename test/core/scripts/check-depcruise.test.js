import { jest } from '@jest/globals';
import path from 'node:path';
import {
  checkDepcruiseTestUtils,
  createCheckDepcruiseHandle,
  findCoreBrowserMainGlobalViolations,
  findCoreGlobalViolations,
  findCoreMathRandomViolations,
} from '../../../src/core/scripts/check-depcruise.js';
import { createBrowserGlobalReferenceFinder } from '../../../src/logic/core/local/check-depcruise-scope.js';
import {
  findCoreBrowserGlobalsInSource,
  stripBrowserMainPolicyNoise,
} from '../../../src/logic/core/scripts/check-depcruise-browser.js';

test.each([
  ['window.document', 0, 'window', true],
  ['(document)', 1, 'document', true],
  ['localStorage', 0, 'localStorage', true],
  ['mywindow.document', 2, 'window', false],
  ['windowName', 0, 'window', false],
  ['window:', 0, 'window', false],
  ['fetch', 0, 'fetch', false],
  ['fetch(', 0, 'fetch', true],
])(
  'lexical policy preserves boundaries in %s',
  (source, index, identifier, expected) => {
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex(source, index, identifier)
    ).toBe(expected);
  }
);

/**
 * Build a file-like dirent stub.
 * @param {string} name Entry name.
 * @returns {{ name: string, isDirectory: () => boolean, isFile: () => boolean }} File dirent stub.
 */
function createDirentFile(name) {
  return {
    name,
    isDirectory: () => false,
    isFile: () => true,
  };
}

/**
 * Build a directory-like dirent stub.
 * @param {string} name Entry name.
 * @returns {{ name: string, isDirectory: () => boolean, isFile: () => boolean }} Directory dirent stub.
 */
function createDirentDirectory(name) {
  return {
    name,
    isDirectory: () => true,
    isFile: () => false,
  };
}

/**
 * Create a scope-analysis dependency stub.
 * @returns {{
 *   parseSourceForScopeAnalysis: (source: string | undefined) => unknown,
 *   analyzeScope: (ast: unknown) => { scopes: Array<{ through: Array<{ identifier?: { name?: string } }> }> },
 * }} Scope-analysis dependency stub.
 */
function createScopeAnalysisDeps() {
  return {
    parseSourceForScopeAnalysis(source) {
      return { source };
    },
    analyzeScope(ast) {
      const source = ast.source ?? '';
      const names = ['localStorage', 'window', 'document'];
      return {
        scopes: [
          {
            through: names
              .filter(name => source.includes(name))
              .map(name => ({ identifier: { name } })),
          },
        ],
      };
    },
  };
}

/**
 * Create a test writer that records written chunks.
 * @returns {{ chunks: string[], write: (text: string) => void }} Writer stub.
 */
function createWriter() {
  const chunks = [];
  return {
    chunks,
    write(text) {
      chunks.push(text);
    },
  };
}

describe('check-depcruise browser helpers', () => {
  test('filters scope references to allowed browser globals', () => {
    expect(
      findCoreBrowserGlobalsInSource(
        'window localStorage document',
        createScopeAnalysisDeps(),
        ['window', 'document']
      )
    ).toEqual(['window', 'document']);
  });

  test('strips browser-main noise when the handle starts at line zero', () => {
    expect(
      stripBrowserMainPolicyNoise('export function createMainHandle() {}\n')
    ).toBe('export function createMainHandle() {}\n');
    expect(stripBrowserMainPolicyNoise(null)).toBe('');
    expect(
      stripBrowserMainPolicyNoise(
        'noise\n  export function createMainHandle() {}'
      )
    ).toBe('  export function createMainHandle() {}');
  });
});

describe('findCoreMathRandomViolations', () => {
  test('finds direct Math.random usage while ignoring comments and strings', () => {
    const readFileSync = jest.fn(filePath => {
      if (filePath.endsWith('match.js')) {
        return [
          'const value = Math.random();',
          "const single = 'Math.random';",
          'const double = "Math.random";',
          'const template = `Math.random`;',
          "const escapedSingle = '\\\\';",
          'const escapedTemplate = `\\\\`;',
          '// Math.random should not count',
          '/* Math.random should not count either */',
          'const ignored = aMath.random;',
        ].join('\n');
      }

      return ['const note = `Math.random in a template literal`;'].join('\n');
    });
    const readdirSync = jest.fn(dirPath => {
      if (dirPath === '/repo/src/core') {
        return [
          createDirentFile('match.js'),
          createDirentFile('notes.txt'),
          createDirentDirectory('nested'),
        ];
      }

      if (dirPath === '/repo/src/core/nested') {
        return [];
      }

      return [];
    });

    const violations = findCoreMathRandomViolations({
      readFileSync,
      readdirSync,
      rootDir: '/repo',
      sourceRoot: 'src/core',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    });

    expect(violations).toEqual([
      { filePath: 'src/core/match.js', occurrences: 1 },
    ]);
  });

  test('counts multiple direct uses in one file as plural violations', () => {
    const readFileSync = jest.fn(() =>
      ['const first = Math.random();', 'const second = Math.random();'].join(
        '\n'
      )
    );
    const readdirSync = jest.fn(() => [createDirentFile('double.js')]);

    const dependencies = {
      readFileSync,
      readdirSync,
      rootDir: '/repo',
      sourceRoot: 'src/core',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    };
    const violations = findCoreMathRandomViolations(dependencies);

    expect(violations).toEqual([
      { filePath: 'src/core/double.js', occurrences: 2 },
    ]);
    violations[0].occurrences = 99;
    const rescanned = findCoreMathRandomViolations(dependencies);
    expect(rescanned).toEqual([
      { filePath: 'src/core/double.js', occurrences: 2 },
    ]);
    expect(rescanned[0]).not.toBe(violations[0]);
  });

  test('scanQuotedString closes quoted strings and respects escapes', () => {
    expect(
      checkDepcruiseTestUtils.scanQuotedString("'abc'", 4, "'", 'code')
    ).toEqual({ count: 0, nextIndex: 5, nextState: 'code' });
    expect(
      checkDepcruiseTestUtils.scanQuotedString("'\\\\'", 1, "'", 'code')
    ).toEqual({ count: 0, nextIndex: 3, nextState: 'code' });
  });

  test('isBoundary treats missing characters as boundaries', () => {
    expect(checkDepcruiseTestUtils.isBoundary(undefined)).toBe(true);
  });

  test('isEmptyScanResult recognizes empty and non-empty scan outputs', () => {
    expect(checkDepcruiseTestUtils.isEmptyScanResult(0)).toBe(true);
    expect(checkDepcruiseTestUtils.isEmptyScanResult(2)).toBe(false);
    expect(checkDepcruiseTestUtils.isEmptyScanResult([])).toBe(true);
    expect(checkDepcruiseTestUtils.isEmptyScanResult(['hit'])).toBe(false);
    expect(checkDepcruiseTestUtils.isEmptyScanResult(null)).toBe(true);
  });

  test('normalizeCheckDepcruiseOptions fills every default dependency', () => {
    expect(
      checkDepcruiseTestUtils.normalizeCheckDepcruiseOptions({
        pathModule: path,
        scopeAnalysisDeps: createScopeAnalysisDeps(),
      })
    ).toMatchObject({
      rootDir: '.',
      sourceRoot: 'src/core',
      configPath: 'dependency-cruiser.config.cjs',
    });
  });

  test('normalizeCheckDepcruiseOptions requires injected path helpers', () => {
    expect(() =>
      checkDepcruiseTestUtils.normalizeCheckDepcruiseOptions({})
    ).toThrow('pathModule is required.');
    expect(() =>
      checkDepcruiseTestUtils.normalizeCheckDepcruiseOptions()
    ).toThrow('pathModule is required.');
  });

  test('stripBrowserMainPolicyNoise keeps only executable browser main code', () => {
    expect(
      checkDepcruiseTestUtils.stripBrowserMainPolicyNoise(
        [
          "import { createMainHandle } from '../core/browser/main.js';",
          '',
          '/** doc comment */',
          'export function createMainHandle() {',
          '  return function handleMain() {};',
          '}',
        ].join('\n')
      )
    ).toBe(
      [
        'export function createMainHandle() {',
        '  return function handleMain() {};',
        '}',
      ].join('\n')
    );
  });

  test('stripBrowserMainPolicyNoise returns the original text when no handle exists', () => {
    expect(
      checkDepcruiseTestUtils.stripBrowserMainPolicyNoise('const x = 1;\n')
    ).toBe('const x = 1;\n');
    expect(checkDepcruiseTestUtils.stripBrowserMainPolicyNoise(null)).toBe('');
    expect(checkDepcruiseTestUtils.stripBrowserMainPolicyNoise(undefined)).toBe(
      ''
    );
  });
});

describe('findCoreGlobalViolations', () => {
  test('finds direct browser-global usage in any core file while ignoring comments and strings', () => {
    const readFileSync = jest.fn(filePath => {
      if (filePath.endsWith('match.js')) {
        return [
          'const storage = localStorage;',
          'window.addEventListener("load", () => {});',
          'document.addEventListener("click", () => {});',
          "const single = 'localStorage window document';",
          'const double = "localStorage window document";',
          'const template = `localStorage window document`;',
          '// localStorage window document should not count',
          '/* localStorage window document should not count either */',
        ].join('\n');
      }

      return 'const note = `localStorage window document`;';
    });
    const readdirSync = jest.fn(dirPath => {
      if (dirPath === '/repo/src/core') {
        return [
          createDirentFile('match.js'),
          createDirentFile('notes.txt'),
          createDirentDirectory('nested'),
        ];
      }

      if (dirPath === '/repo/src/core/nested') {
        return [];
      }

      return [];
    });

    const dependencies = Object.freeze({
      readFileSync,
      readdirSync,
      rootDir: '/repo',
      sourceRoot: 'src/core',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    });
    const violations = findCoreGlobalViolations(dependencies);
    expect(violations).toEqual([
      {
        filePath: 'src/core/match.js',
        globals: ['localStorage', 'window', 'document'],
      },
    ]);
    violations[0].globals.push('mutated');
    const rescanned = findCoreGlobalViolations(dependencies);
    expect(rescanned[0].globals).toEqual([
      'localStorage',
      'window',
      'document',
    ]);
    expect(rescanned[0]).not.toBe(violations[0]);
  });

  test('uses the default scope analysis dependencies when browser-global scans omit them', () => {
    const readFileSync = jest.fn(filePath => {
      expect(filePath).toBe('/repo/src/core/match.js');
      return [
        'const note = "localStorage window document";',
        'const count = 1;',
      ].join('\n');
    });
    const readdirSync = jest.fn(dirPath => {
      if (dirPath === '/repo/src/core') {
        return [createDirentFile('match.js')];
      }

      return [];
    });

    expect(
      findCoreGlobalViolations({
        readFileSync,
        readdirSync,
        rootDir: '/repo',
        sourceRoot: 'src/core',
        pathModule: path,
      })
    ).toEqual([]);
  });
});

describe('createCheckDepcruiseHandle', () => {
  test('normalizes dependencies once and executes the captured command on repeated calls', () => {
    const spawnImpl = jest.fn(() => ({ status: 0, signal: null }));
    const options = { spawnImpl, pathModule: path };
    const handle = createCheckDepcruiseHandle(options);
    options.spawnImpl = () => {
      throw new Error('must not re-read creation options');
    };
    expect(handle()).toEqual({ exitCode: 0, violations: 0 });
    expect(handle()).toEqual({ exitCode: 0, violations: 0 });
    expect(spawnImpl).toHaveBeenCalledTimes(2);
    expect(spawnImpl.mock.calls[0]).toEqual(spawnImpl.mock.calls[1]);
  });

  test('can be created without explicit options', () => {
    const handle = createCheckDepcruiseHandle({ pathModule: path });

    expect(typeof handle).toBe('function');
  });

  test('requires injected path helpers when options are omitted', () => {
    expect(() => createCheckDepcruiseHandle()).toThrow(
      'pathModule is required.'
    );
  });

  test('uses default options when none are provided', () => {
    const handle = createCheckDepcruiseHandle({ pathModule: path });

    expect(handle()).toEqual({ exitCode: 0, violations: 0 });
  });

  test('uses the parser fallback when browser-global scope analysis receives no source', () => {
    const seenSources = [];
    const references =
      checkDepcruiseTestUtils.defaultScopeAnalysisDeps.parseSourceForScopeAnalysis(
        undefined
      );

    expect(references).toBe('');
    expect(seenSources).toEqual([]);
  });

  test('uses the default file reader when one is not provided', () => {
    const spawnImpl = jest.fn(() => ({ status: 0, signal: null }));
    const readdirSync = jest.fn(() => [createDirentFile('default-reader.js')]);
    const handle = createCheckDepcruiseHandle({
      spawnImpl,
      readdirSync,
      stdout: createWriter(),
      stderr: createWriter(),
      rootDir: '/repo',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    });

    expect(handle()).toEqual({ exitCode: 0, violations: 0 });
  });

  test('uses default scope-analysis dependencies when they are omitted from the gate handle', () => {
    const spawnImpl = jest.fn(() => ({ status: 0, signal: null }));
    const readFileSync = jest.fn();
    const readdirSync = jest.fn(() => []);
    const handle = createCheckDepcruiseHandle({
      spawnImpl,
      readFileSync,
      readdirSync,
      stdout: createWriter(),
      stderr: createWriter(),
      rootDir: '/repo',
      pathModule: path,
    });

    expect(handle()).toEqual({ exitCode: 0, violations: 0 });
  });

  test('passes when dependency-cruiser succeeds and no core violations exist', () => {
    const spawnImpl = jest.fn(() => ({ status: 0, signal: null }));
    const readFileSync = jest.fn();
    const readdirSync = jest.fn(() => []);
    const stdout = createWriter();
    const stderr = createWriter();
    const handle = createCheckDepcruiseHandle({
      spawnImpl,
      readFileSync,
      readdirSync,
      stdout,
      stderr,
      rootDir: '/repo',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    });

    const result = handle();

    expect(result).toEqual({ exitCode: 0, violations: 0 });
    expect(spawnImpl).toHaveBeenCalledWith(
      'depcruise',
      ['--config', 'dependency-cruiser.config.cjs', 'src'],
      { cwd: '/repo', stdio: 'inherit' }
    );
    expect(stdout.chunks.join('')).toContain(
      'Checked dependency-cruiser: no core global dependencies.'
    );
    expect(stderr.chunks).toEqual([]);
  });

  test('fails when a core file uses Math.random directly', () => {
    const spawnImpl = jest.fn(() => ({ status: 0, signal: null }));
    const readFileSync = jest.fn(() => 'const value = Math.random();\n');
    const readdirSync = jest.fn(() => [createDirentFile('random.js')]);
    const stdout = createWriter();
    const stderr = createWriter();
    const handle = createCheckDepcruiseHandle({
      spawnImpl,
      readFileSync,
      readdirSync,
      stdout,
      stderr,
      rootDir: '/repo',
      sourceRoot: 'src/core',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    });

    const result = handle();

    expect(result).toEqual({ exitCode: 1, violations: 1 });
    expect(stdout.chunks).toEqual([]);
    expect(stderr.chunks.join('')).toContain(
      'Dependency-cruiser core policy found 1 violation.'
    );
    expect(stderr.chunks.join('')).toContain(
      'src/core/random.js uses the injected random source directly 1 time.'
    );
  });
});

describe('createCheckDepcruiseHandle browser-main policy', () => {
  test('detects browser globals in the core browser main entry when present', () => {
    const readFileSync = jest.fn(() =>
      [
        'export function createMainHandle() {',
        '  // localStorage should not count in comments',
        '  /* window should not count in block comments */',
        "  const singleQuoted = 'window should not count in single quotes';",
        '  const quotedDocument = "document should not count in strings";',
        '  const templatedStorage = `localStorage should not count in templates`;',
        '  const dependencyBag = { fetch: fetchFn, localStorage: storageObj };',
        'const storage = localStorage;',
        'window.addEventListener("load", () => {});',
        'document.addEventListener("click", () => {});',
        'return storage + quotedDocument + templatedStorage + singleQuoted + dependencyBag;',
        '}',
      ].join('\n')
    );
    const dependencies = Object.freeze({
      readFileSync,
      rootDir: '/repo',
      sourceRoot: 'src/custom-core',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    });
    const violations = findCoreBrowserMainGlobalViolations(dependencies);
    expect(violations).toEqual([
      {
        filePath: 'src/custom-core/browser/main.js',
        globals: ['localStorage', 'window', 'document'],
      },
    ]);
    expect(readFileSync).toHaveBeenCalledWith(
      '/repo/src/custom-core/browser/main.js',
      'utf8'
    );
    violations[0].globals.push('mutated');
    const rescanned = findCoreBrowserMainGlobalViolations(dependencies);
    expect(rescanned[0].globals).toEqual([
      'localStorage',
      'window',
      'document',
    ]);
    expect(rescanned[0]).not.toBe(violations[0]);
  });

  test('preserves browser-main file reader failures unchanged', () => {
    const failure = new Error('cannot read browser entrypoint');
    let caught;
    try {
      findCoreBrowserMainGlobalViolations({
        readFileSync() {
          throw failure;
        },
        rootDir: '/repo',
        pathModule: path,
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBe(failure);
  });

  test('returns no browser-main violations when the entry is clean', () => {
    const readFileSync = jest.fn(() =>
      [
        'export function createMainHandle() {',
        '  const fetchFn = options.fetchFn;',
        '  return function handleMain() {',
        '    return fetchFn;',
        '  };',
        '}',
      ].join('\n')
    );
    expect(
      findCoreBrowserMainGlobalViolations({
        readFileSync,
        rootDir: '/repo',
        sourceRoot: 'src/core',
        pathModule: path,
        scopeAnalysisDeps: createScopeAnalysisDeps(),
      })
    ).toEqual([]);
  });

  test('uses the default source root and scope analysis dependencies for browser-main scans', () => {
    const readFileSync = jest.fn(filePath => {
      expect(filePath).toBe('/repo/src/core/browser/main.js');
      return [
        'export function createMainHandle() {',
        '  return function handleMain() {',
        '    return 1;',
        '  };',
        '}',
      ].join('\n');
    });

    expect(
      findCoreBrowserMainGlobalViolations({
        readFileSync,
        rootDir: '/repo',
        pathModule: path,
      })
    ).toEqual([]);
  });

  test('returns false for browser globals that are not recognized by the policy', () => {
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex('crypto', 0, 'crypto')
    ).toBe(false);
  });

  test('recognizes browser globals through property and bare usage checks', () => {
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex(
        'window.addEventListener',
        0,
        'window'
      )
    ).toBe(true);
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex(
        'document.body',
        0,
        'document'
      )
    ).toBe(true);
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex(
        'localStorage',
        0,
        'localStorage'
      )
    ).toBe(true);
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex('fetch(', 0, 'fetch')
    ).toBe(true);
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex('fetch:', 0, 'fetch')
    ).toBe(false);
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex(
        'localStorage:',
        0,
        'localStorage'
      )
    ).toBe(false);
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex('window:', 0, 'window')
    ).toBe(false);
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex('foo', 0, 'window')
    ).toBe(false);
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex('foo', 0, 'fetch')
    ).toBe(false);
    expect(
      checkDepcruiseTestUtils.isBrowserGlobalAtIndex('foo', 0, 'localStorage')
    ).toBe(false);
  });

  test('recognizes fetch usage only for direct calls and shorthand values', () => {
    expect(
      checkDepcruiseTestUtils.hasFetchUsageAtIndex('fetch("/blog.json")', 0)
    ).toBe(true);
    expect(checkDepcruiseTestUtils.hasFetchUsageAtIndex('fetch.url', 0)).toBe(
      false
    );
    expect(checkDepcruiseTestUtils.hasFetchUsageAtIndex('fetchx', 0)).toBe(
      false
    );
    expect(checkDepcruiseTestUtils.hasFetchUsageAtIndex('fetch', 0)).toBe(
      false
    );
    expect(checkDepcruiseTestUtils.hasFetchUsageAtIndex('fetch:', 0)).toBe(
      false
    );
  });
});

describe('createCheckDepcruiseHandle browser-global gate', () => {
  test('reports browser-global violations through the dependency-cruiser gate', () => {
    const spawnImpl = jest.fn(() => ({ status: 0, signal: null }));
    const readFileSync = jest.fn(filePath => {
      if (filePath === '/repo/src/core/global-usage.js') {
        return [
          'export function handle() {',
          '  const storage = localStorage;',
          '  const response = fetch("/blog.json");',
          '  window.addEventListener("load", () => {});',
          '  document.addEventListener("click", () => {});',
          '  return storage + response;',
          '}',
        ].join('\n');
      }

      return '';
    });
    const readdirSync = jest.fn(dirPath => {
      if (dirPath === '/repo/src/core') {
        return [createDirentFile('global-usage.js')];
      }

      return [];
    });
    const stdout = createWriter();
    const stderr = createWriter();
    const handle = createCheckDepcruiseHandle({
      spawnImpl,
      readFileSync,
      readdirSync,
      stdout,
      stderr,
      rootDir: '/repo',
      sourceRoot: 'src/core',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    });

    const result = handle();

    expect(result).toEqual({ exitCode: 1, violations: 1 });
    expect(stdout.chunks).toEqual([]);
    expect(stderr.chunks.join('')).toContain(
      'Dependency-cruiser core global policy found 1 violation.'
    );
    expect(stderr.chunks.join('')).toContain(
      'src/core/global-usage.js uses browser globals directly: localStorage, window, document.'
    );
  });

  test('exposes the default scope-analysis fallbacks for coverage', () => {
    expect(
      checkDepcruiseTestUtils.defaultScopeAnalysisDeps.parseSourceForScopeAnalysis(
        null
      )
    ).toBe('');
    expect(
      checkDepcruiseTestUtils.defaultScopeAnalysisDeps.analyzeScope({})
    ).toEqual({ scopes: [] });
  });

  test('reports plural violations when multiple files violate the policy', () => {
    const spawnImpl = jest.fn(() => ({ status: 0, signal: null }));
    const readFileSync = jest.fn(filePath => {
      if (filePath.endsWith('alpha.js')) {
        return 'const first = Math.random();\nconst second = Math.random();\n';
      }

      return 'const value = Math.random();\n';
    });
    const readdirSync = jest.fn(() => [
      createDirentFile('alpha.js'),
      createDirentFile('beta.js'),
    ]);
    const stdout = createWriter();
    const stderr = createWriter();
    const handle = createCheckDepcruiseHandle({
      spawnImpl,
      readFileSync,
      readdirSync,
      stdout,
      stderr,
      rootDir: '/repo',
      sourceRoot: 'src/core',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    });

    const result = handle();

    expect(result).toEqual({ exitCode: 1, violations: 2 });
    expect(stderr.chunks.join('')).toContain(
      'Dependency-cruiser core policy found 2 violations.'
    );
    expect(stderr.chunks.join('')).toContain(
      'src/core/alpha.js uses the injected random source directly 2 times.'
    );
    expect(stderr.chunks.join('')).toContain(
      'src/core/beta.js uses the injected random source directly 1 time.'
    );
  });

  test('uses the default error writer when violations are found', () => {
    const spawnImpl = jest.fn(() => ({ status: 0, signal: null }));
    const readFileSync = jest.fn(() => 'const value = Math.random();\n');
    const readdirSync = jest.fn(() => [createDirentFile('default-stderr.js')]);
    const stdout = createWriter();
    const handle = createCheckDepcruiseHandle({
      spawnImpl,
      readFileSync,
      readdirSync,
      stdout,
      rootDir: '/repo',
      sourceRoot: 'src/core',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    });

    expect(handle()).toEqual({ exitCode: 1, violations: 1 });
    expect(stdout.chunks).toEqual([]);
  });

  test('reports launch failures and exit codes', () => {
    const readFileSync = jest.fn();
    const readdirSync = jest.fn(() => []);

    const errorResult = createCheckDepcruiseHandle({
      spawnImpl: jest.fn(() => ({ error: new Error('boom') })),
      readFileSync,
      readdirSync,
      stdout: createWriter(),
      stderr: createWriter(),
      rootDir: '/repo',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    })();

    const signalWriter = createWriter();
    const signalResult = createCheckDepcruiseHandle({
      spawnImpl: jest.fn(() => ({ status: null, signal: 'SIGTERM' })),
      readFileSync,
      readdirSync,
      stdout: createWriter(),
      stderr: signalWriter,
      rootDir: '/repo',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    })();

    const statusResult = createCheckDepcruiseHandle({
      spawnImpl: jest.fn(() => ({ status: 2, signal: null })),
      readFileSync,
      readdirSync,
      stdout: createWriter(),
      stderr: createWriter(),
      rootDir: '/repo',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    })();

    const missingStatusResult = createCheckDepcruiseHandle({
      spawnImpl: jest.fn(() => ({ status: undefined, signal: null })),
      readFileSync,
      readdirSync,
      stdout: createWriter(),
      stderr: createWriter(),
      rootDir: '/repo',
      pathModule: path,
      scopeAnalysisDeps: createScopeAnalysisDeps(),
    })();

    expect(errorResult).toEqual({ exitCode: 1, violations: 0 });
    expect(signalResult).toEqual({ exitCode: 1, violations: 0 });
    expect(statusResult).toEqual({ exitCode: 2, violations: 0 });
    expect(missingStatusResult).toEqual({ exitCode: 1, violations: 0 });
    expect(signalWriter.chunks.join('')).toContain(
      'Dependency-cruiser gate was terminated by signal SIGTERM'
    );
  });
});

describe('createBrowserGlobalReferenceFinder', () => {
  test('normalizes missing source text and filters core browser globals', () => {
    const seenSources = [];
    const findBrowserGlobalReferences = createBrowserGlobalReferenceFinder({
      parseSourceForScopeAnalysis(source) {
        seenSources.push(source);
        return { source };
      },
      analyzeScope(ast) {
        const source = ast.source ?? '';
        return {
          scopes: [
            {
              through: [
                { identifier: { name: 'localStorage' } },
                { identifier: { name: 'window' } },
                { identifier: { name: 'document' } },
                { identifier: { name: 'fetch' } },
                { identifier: { name: 'crypto' } },
              ].filter(({ identifier }) => source.includes(identifier.name)),
            },
          ],
        };
      },
    });

    expect(findBrowserGlobalReferences(undefined)).toEqual([]);
    expect(findBrowserGlobalReferences('localStorage window document')).toEqual(
      ['localStorage', 'window', 'document']
    );
    expect(seenSources).toEqual(['', 'localStorage window document']);
  });

  test('ignores non-browser globals and missing identifiers', () => {
    const findBrowserGlobalReferences = createBrowserGlobalReferenceFinder({
      parseSourceForScopeAnalysis(source) {
        return { source };
      },
      analyzeScope() {
        return {
          scopes: [
            {
              through: [
                { identifier: { name: 'crypto' } },
                {},
                { identifier: {} },
                { identifier: { name: 42 } },
              ],
            },
          ],
        };
      },
    });

    expect(findBrowserGlobalReferences('anything')).toEqual([]);
  });
});

test.each([
  ["const label = 'prefix Math.random()';", 0],
  ['const label = "prefix Math.random()";', 0],
  ['const label = `prefix Math.random()`; Math.random();', 1],
  ["const label = 'prefix \\' Math.random()'; Math.random();", 1],
  ['const label = "prefix \\" Math.random()"; Math.random();', 1],
])(
  'quoted text stays outside the random-source policy: %s',
  (source, count) => {
    const violations = findCoreMathRandomViolations({
      readFileSync: () => source,
      readdirSync: () => [createDirentFile('quoted.js')],
      rootDir: '/repo',
      sourceRoot: 'src/core',
      pathModule: path,
    });
    expect(
      violations.reduce((total, violation) => total + violation.occurrences, 0)
    ).toBe(count);
  }
);
