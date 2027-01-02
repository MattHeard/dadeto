import { createCopyCore } from '../../src/build/adapters/static-copy.js';
import { jest } from '@jest/globals';
import path from 'path';
import {
  createConsoleMessageLogger,
  createCopyDirectories,
  createSharedDirectoryEntries,
  createStaticSiteCopyDirectories,
} from '../../src/logic/core/build/blog.js';

const posix = path.posix;

const createDirectories = () => {
  const projectRoot = '/project';
  const srcDir = posix.join(projectRoot, 'src');
  const publicDir = posix.join(projectRoot, 'public');
  return {
    projectRoot,
    srcDir,
    publicDir,
    srcAdaptersDir: posix.join(srcDir, 'adapters'),
    publicAdaptersDir: posix.join(publicDir, 'adapters'),
    srcBrowserAssetsDir: posix.join(srcDir, 'browser/assets'),
    srcContentBlogMediaDir: posix.join(srcDir, 'content/blog-media'),
    srcContentPagesDir: posix.join(srcDir, 'content/pages'),
    srcToysDir: posix.join(srcDir, 'core/browser/toys'),
    publicToysDir: posix.join(publicDir, 'toys'),
    srcBrowserDir: posix.join(srcDir, 'browser'),
    publicBrowserDir: posix.join(publicDir, 'browser'),
    srcUtilsDir: posix.join(srcDir, 'utils'),
    publicUtilsDir: posix.join(publicDir, 'utils'),
    srcCoreDir: posix.join(srcDir, 'core'),
    publicCoreDir: posix.join(publicDir, 'core'),
    srcCoreBrowserDir: posix.join(srcDir, 'core/browser'),
    publicCoreBrowserDir: posix.join(publicDir, 'core/browser'),
    srcCoreInterpretabilityDir: posix.join(srcDir, 'core/interpretability'),
    publicCoreInterpretabilityDir: posix.join(
      publicDir,
      'core/interpretability'
    ),
    srcBoundaryCapabilitiesDir: posix.join(
      srcDir,
      'logic/boundary/capabilities'
    ),
    publicBoundaryCapabilitiesDir: posix.join(
      publicDir,
      'logic/boundary/capabilities'
    ),
    srcCoreObjectMinuteRentalSearchDir: posix.join(
      srcDir,
      'core/object-minute-rental-search'
    ),
    publicCoreObjectMinuteRentalSearchDir: posix.join(
      publicDir,
      'core/object-minute-rental-search'
    ),
    srcNodeModulesZodV4Dir: posix.join(projectRoot, 'node_modules/zod/v4'),
    publicVendorZodV4Dir: posix.join(publicDir, 'vendor/zod/v4'),
  };
};

const createFileEntry = name => ({
  name,
  isFile: () => true,
  isDirectory: () => false,
});

const createDirectoryEntry = name => ({
  name,
  isFile: () => false,
  isDirectory: () => true,
});

describe('createSharedDirectoryEntries', () => {
  it('creates paired entries for shared directories', () => {
    const projectRoot = '/project';
    const srcDir = posix.join(projectRoot, 'src');
    const publicDir = posix.join(projectRoot, 'public');

    const entries = createSharedDirectoryEntries({
      path: posix,
      srcDir,
      publicDir,
    });

    expect(entries).toContainEqual([
      'srcAdaptersDir',
      posix.join(srcDir, 'adapters'),
    ]);
    expect(entries).toContainEqual([
      'publicAdaptersDir',
      posix.join(publicDir, 'adapters'),
    ]);
    expect(entries).toContainEqual([
      'srcBrowserDir',
      posix.join(srcDir, 'browser'),
    ]);
    expect(entries).toContainEqual([
      'publicBrowserDir',
      posix.join(publicDir, 'browser'),
    ]);
    expect(entries).toContainEqual([
      'srcCoreBrowserDir',
      posix.join(srcDir, 'core/browser'),
    ]);
    expect(entries).toContainEqual([
      'publicCoreBrowserDir',
      posix.join(publicDir, 'core/browser'),
    ]);
    expect(entries).toContainEqual([
      'srcCoreInterpretabilityDir',
      posix.join(srcDir, 'core/interpretability'),
    ]);
    expect(entries).toContainEqual([
      'publicCoreInterpretabilityDir',
      posix.join(publicDir, 'core/interpretability'),
    ]);
    expect(entries).toContainEqual([
      'srcBoundaryCapabilitiesDir',
      posix.join(srcDir, 'logic/boundary/capabilities'),
    ]);
    expect(entries).toContainEqual([
      'publicBoundaryCapabilitiesDir',
      posix.join(publicDir, 'logic/boundary/capabilities'),
    ]);
    expect(entries).toContainEqual([
      'srcCoreObjectMinuteRentalSearchDir',
      posix.join(srcDir, 'core/object-minute-rental-search'),
    ]);
    expect(entries).toContainEqual([
      'publicCoreObjectMinuteRentalSearchDir',
      posix.join(publicDir, 'core/object-minute-rental-search'),
    ]);
    expect(entries).toContainEqual(['srcCoreDir', posix.join(srcDir, 'core')]);
    expect(entries).toContainEqual([
      'publicCoreDir',
      posix.join(publicDir, 'core'),
    ]);
  });

  it('allows custom directory pairs to be provided', () => {
    const projectRoot = '/project';
    const srcDir = posix.join(projectRoot, 'src');
    const publicDir = posix.join(projectRoot, 'public');
    const pairs = [{ key: 'Docs', relativePath: 'docs' }];

    const entries = createSharedDirectoryEntries({
      path: posix,
      srcDir,
      publicDir,
      pairs,
    });

    expect(entries).toEqual([
      ['srcDocsDir', posix.join(srcDir, 'docs')],
      ['publicDocsDir', posix.join(publicDir, 'docs')],
    ]);
  });

  it('supports overriding the public directory path', () => {
    const projectRoot = '/project';
    const srcDir = posix.join(projectRoot, 'src');
    const publicDir = posix.join(projectRoot, 'public');
    const pairs = [
      {
        key: 'Widgets',
        relativePath: 'core/widgets',
        publicRelativePath: 'widgets',
      },
    ];

    const entries = createSharedDirectoryEntries({
      path: posix,
      srcDir,
      publicDir,
      pairs,
    });

    expect(entries).toEqual([
      ['srcWidgetsDir', posix.join(srcDir, 'core/widgets')],
      ['publicWidgetsDir', posix.join(publicDir, 'widgets')],
    ]);
  });
});

describe('createConsoleMessageLogger', () => {
  it('maps info and warn messages to a console-like dependency', () => {
    const consoleLike = {
      log: jest.fn(),
      warn: jest.fn(),
    };
    const logger = createConsoleMessageLogger(consoleLike);

    logger.info('copied');
    logger.warn('missing');

    expect(consoleLike.log).toHaveBeenCalledWith('copied');
    expect(consoleLike.warn).toHaveBeenCalledWith('missing');
  });
});

describe('copy directory map helpers', () => {
  it('creates copy directories from base and shared entries', () => {
    const directories = createDirectories();
    const sharedDirectoryEntries = [
      ['srcBrowserDir', directories.srcBrowserDir],
      ['publicBrowserDir', directories.publicBrowserDir],
    ];

    expect(
      createCopyDirectories(
        {
          projectRoot: directories.projectRoot,
          srcDir: directories.srcDir,
          publicDir: directories.publicDir,
        },
        sharedDirectoryEntries
      )
    ).toEqual({
      projectRoot: directories.projectRoot,
      srcDir: directories.srcDir,
      publicDir: directories.publicDir,
      srcBrowserDir: directories.srcBrowserDir,
      publicBrowserDir: directories.publicBrowserDir,
    });
  });

  it('creates the full static-site copy directory map', () => {
    const directories = createDirectories();

    expect(
      createStaticSiteCopyDirectories({
        path: posix,
        projectRoot: directories.projectRoot,
        srcDir: directories.srcDir,
        publicDir: directories.publicDir,
      })
    ).toMatchObject({
      projectRoot: directories.projectRoot,
      srcDir: directories.srcDir,
      publicDir: directories.publicDir,
      srcBrowserDir: directories.srcBrowserDir,
      publicBrowserDir: directories.publicBrowserDir,
      srcCoreBrowserDir: directories.srcCoreBrowserDir,
      publicCoreBrowserDir: directories.publicCoreBrowserDir,
      srcCoreInterpretabilityDir: directories.srcCoreInterpretabilityDir,
      publicCoreInterpretabilityDir: directories.publicCoreInterpretabilityDir,
      srcCoreDir: directories.srcCoreDir,
      publicCoreDir: directories.publicCoreDir,
      srcBrowserAssetsDir: directories.srcBrowserAssetsDir,
      srcContentBlogMediaDir: directories.srcContentBlogMediaDir,
      srcContentPagesDir: directories.srcContentPagesDir,
      srcNodeModulesZodV4Dir: directories.srcNodeModulesZodV4Dir,
      publicVendorZodV4Dir: directories.publicVendorZodV4Dir,
    });
  });
});

describe('createCopyCore', () => {
  let directories;
  let core;
  let createPathAdapters;

  beforeEach(() => {
    directories = createDirectories();
    createPathAdapters = jest.fn(() => posix);
    core = createCopyCore({
      createPathAdapters,
      projectRoot: directories.projectRoot,
      publicDir: directories.publicDir,
      srcDir: directories.srcDir,
    });
  });

  it('throws when the copy workflow is run without filesystem adapters', () => {
    const copyCoreWithoutFs = createCopyCore({
      createPathAdapters,
      projectRoot: directories.projectRoot,
      publicDir: directories.publicDir,
      srcDir: directories.srcDir,
    });

    expect(() => copyCoreWithoutFs.runCopyWorkflow()).toThrow(
      new Error('Missing createFsAdapters dependency for copy workflow.')
    );
  });

  it('runs the copy workflow when filesystem adapters are available', () => {
    const io = {
      directoryExists: jest.fn(() => false),
      createDirectory: jest.fn(),
      removeDirectory: jest.fn(),
      copyFile: jest.fn(),
      readDirEntries: jest.fn(() => []),
    };
    const createFsAdapters = jest.fn(() => io);
    const copyCoreWithFs = createCopyCore({
      createFsAdapters,
      createPathAdapters,
      projectRoot: directories.projectRoot,
      publicDir: directories.publicDir,
      srcDir: directories.srcDir,
    });

    expect(() => copyCoreWithFs.runCopyWorkflow()).not.toThrow();
    expect(createFsAdapters).toHaveBeenCalledTimes(1);
  });

  describe('formatPathForLog', () => {
    it("returns '.' when the target is the project root", () => {
      expect(core.formatPathForLog(directories.projectRoot)).toBe('.');
    });

    it('returns a relative path for files inside the project', () => {
      const filePath = posix.join(
        directories.projectRoot,
        'src/core/browser/toys/widget.js'
      );
      expect(core.formatPathForLog(filePath)).toBe(
        'src/core/browser/toys/widget.js'
      );
    });

    it('returns the original path for files outside of the project', () => {
      const externalPath = '/external/file.js';
      expect(core.formatPathForLog(externalPath)).toBe(externalPath);
    });
  });

  describe('file entry helpers', () => {
    it('validates JavaScript file endings', () => {
      expect(core.isCorrectJsFileEnding('widget.js')).toBe(true);
      expect(core.isCorrectJsFileEnding('widget.test.js')).toBe(false);
      expect(core.isCorrectJsFileEnding('widget.ts')).toBe(false);
    });

    it('identifies JavaScript files', () => {
      const jsEntry = createFileEntry('widget.js');
      const testEntry = createFileEntry('widget.test.js');
      const dirEntry = createDirectoryEntry('nested');
      expect(core.isJsFile(jsEntry)).toBe(true);
      expect(core.isJsFile(testEntry)).toBe(false);
      expect(core.isJsFile(dirEntry)).toBe(false);
    });

    it('determines which entries should be inspected', () => {
      const jsEntry = createFileEntry('widget.js');
      const svgEntry = createFileEntry('icon.svg');
      const dirEntry = createDirectoryEntry('nested');
      expect(core.shouldCheckEntry(dirEntry)).toBe(true);
      expect(core.shouldCheckEntry(jsEntry)).toBe(true);
      expect(core.shouldCheckEntry(svgEntry)).toBe(false);
    });
  });

  describe('copy entries helper', () => {
    it('applies the resolver and copies the entries', async () => {
      const entries = [
        {
          source: posix.join(directories.srcToysDir, 'one.js'),
          destination: posix.join(directories.publicToysDir, 'one.js'),
        },
        {
          source: posix.join(directories.srcToysDir, 'two.js'),
          destination: posix.join(directories.publicToysDir, 'two.js'),
        },
      ];
      const io = {
        directoryExists: jest.fn().mockReturnValue(true),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };
      const resolveMessage = jest
        .fn()
        .mockImplementation(entry => `copied ${entry.source}`);
      const copyFile = (source, destination, message) =>
        core.copyFileWithDirectories({
          io,
          source,
          destination,
          messageLogger: logger,
          formatPathForLog: core.formatPathForLog,
          ensureDirectoryExists: core.ensureDirectoryExists,
          dirname: posix.dirname,
          message,
        });

      await core.copyEntries(entries, io, {
        messageLogger: logger,
        resolveMessage,
        copyFile,
      });

      expect(resolveMessage).toHaveBeenCalledTimes(entries.length);
      expect(resolveMessage).toHaveBeenCalledWith(entries[0]);
      expect(logger.info).toHaveBeenCalledTimes(entries.length);
      expect(logger.info).toHaveBeenCalledWith(`copied ${entries[0].source}`);
      expect(io.copyFile).toHaveBeenCalledTimes(entries.length);
      expect(io.copyFile).toHaveBeenNthCalledWith(
        1,
        entries[0].source,
        entries[0].destination
      );
      expect(io.copyFile).toHaveBeenNthCalledWith(
        2,
        entries[1].source,
        entries[1].destination
      );
    });
  });
});

describe('createCopyCore directory traversal', () => {
  let directories;
  let core;
  let createPathAdapters;

  beforeEach(() => {
    directories = createDirectories();
    createPathAdapters = jest.fn(() => posix);
    core = createCopyCore({
      createPathAdapters,
      projectRoot: directories.projectRoot,
      publicDir: directories.publicDir,
      srcDir: directories.srcDir,
    });
  });

  describe('directory traversal', () => {
    it('returns new files for directories and files', () => {
      const listEntries = jest.fn(dir => {
        if (dir === posix.join(directories.srcToysDir, 'nested')) {
          return [createFileEntry('deep.js')];
        }
        return [];
      });

      const directoryEntry = createDirectoryEntry('nested');
      const fileEntry = createFileEntry('keep.js');
      const dirPath = posix.join(directories.srcToysDir, 'nested');
      const filePath = posix.join(directories.srcToysDir, 'keep.js');

      expect(
        core.getActualNewFiles(directoryEntry, dirPath, listEntries)
      ).toEqual([posix.join(dirPath, 'deep.js')]);
      expect(core.getActualNewFiles(fileEntry, filePath, listEntries)).toEqual([
        filePath,
      ]);
    });

    it('filters entries when accumulating JavaScript files', () => {
      const entriesMap = new Map();
      entriesMap.set(directories.srcToysDir, [
        createFileEntry('keep.js'),
        createFileEntry('skip.test.js'),
        createFileEntry('README.md'),
        createDirectoryEntry('nested'),
      ]);
      entriesMap.set(posix.join(directories.srcToysDir, 'nested'), [
        createFileEntry('nested.js'),
        createDirectoryEntry('deep'),
      ]);
      entriesMap.set(posix.join(directories.srcToysDir, 'nested/deep'), [
        createFileEntry('deep.js'),
      ]);

      const listEntries = jest.fn(dir => entriesMap.get(dir) ?? []);

      const result = core.findJsFiles(directories.srcToysDir, listEntries);
      expect(result).toEqual([
        posix.join(directories.srcToysDir, 'keep.js'),
        posix.join(directories.srcToysDir, 'nested/nested.js'),
        posix.join(directories.srcToysDir, 'nested/deep/deep.js'),
      ]);
    });

    it('returns possible new files when the entry should be checked', () => {
      const fileEntry = createFileEntry('keep.js');
      const dirEntry = createDirectoryEntry('nested');
      const ignoredEntry = createFileEntry('README.md');
      const listEntries = jest.fn().mockReturnValue([]);
      const dirPath = posix.join(directories.srcToysDir, 'nested');
      const filePath = posix.join(directories.srcToysDir, 'keep.js');

      expect(core.getPossibleNewFiles(dirEntry, dirPath, listEntries)).toEqual(
        []
      );
      expect(listEntries).toHaveBeenCalledWith(dirPath);
      expect(
        core.getPossibleNewFiles(fileEntry, filePath, listEntries)
      ).toEqual([filePath]);
      expect(
        core.getPossibleNewFiles(ignoredEntry, filePath, listEntries)
      ).toEqual([]);
    });

    it('accumulates JavaScript file paths', () => {
      const jsFiles = ['existing.js'];
      const entry = createFileEntry('next.js');
      const fullPath = posix.join(directories.srcToysDir, 'next.js');
      const listEntries = jest.fn();
      expect(
        core.accumulateJsFiles(jsFiles, entry, {
          dir: directories.srcToysDir,
          listEntries,
        })
      ).toEqual(['existing.js', fullPath]);
    });
  });

  describe('copy pair helpers', () => {
    it('creates copy pairs from file paths', () => {
      const files = [
        posix.join(directories.srcToysDir, 'one.js'),
        posix.join(directories.srcToysDir, 'nested/two.js'),
      ];
      expect(
        core.createCopyPairs(
          files,
          directories.srcToysDir,
          directories.publicDir
        )
      ).toEqual([
        {
          source: posix.join(directories.srcToysDir, 'one.js'),
          destination: posix.join(directories.publicDir, 'one.js'),
        },
        {
          source: posix.join(directories.srcToysDir, 'nested/two.js'),
          destination: posix.join(directories.publicDir, 'nested/two.js'),
        },
      ]);
    });

    it('ensures directories exist before copying files', () => {
      const io = {
        directoryExists: jest.fn().mockReturnValue(false),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };
      const source = posix.join(directories.srcToysDir, 'widget.js');
      const destination = posix.join(directories.publicToysDir, 'widget.js');

      core.copyFileWithDirectories({
        io,
        source,
        destination,
        messageLogger: logger,
        formatPathForLog: core.formatPathForLog,
        ensureDirectoryExists: core.ensureDirectoryExists,
        dirname: posix.dirname,
      });

      expect(io.createDirectory).toHaveBeenCalledWith(
        directories.publicToysDir
      );
      expect(io.copyFile).toHaveBeenCalledWith(source, destination);
      expect(logger.info).toHaveBeenCalledWith(
        'Copied: src/core/browser/toys/widget.js -> public/toys/widget.js'
      );

      const customMessage = 'Custom copy';
      const existingIo = {
        directoryExists: jest.fn().mockReturnValue(true),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
      };
      core.copyFileWithDirectories({
        io: existingIo,
        source,
        destination,
        messageLogger: logger,
        message: customMessage,
        formatPathForLog: core.formatPathForLog,
        ensureDirectoryExists: core.ensureDirectoryExists,
        dirname: posix.dirname,
      });
      expect(logger.info).toHaveBeenCalledWith(customMessage);
      expect(existingIo.createDirectory).not.toHaveBeenCalled();
    });

    it('copies each pair of files', () => {
      const pairs = [
        {
          source: posix.join(directories.srcToysDir, 'one.js'),
          destination: posix.join(directories.publicToysDir, 'one.js'),
        },
        {
          source: posix.join(directories.srcToysDir, 'two.js'),
          destination: posix.join(directories.publicToysDir, 'two.js'),
        },
      ];
      const io = {
        directoryExists: jest.fn().mockReturnValue(true),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
      };
      core.copyFilePairs({
        copyPairs: pairs,
        copyFile: io.copyFile,
      });

      expect(io.copyFile).toHaveBeenNthCalledWith(
        1,
        pairs[0].source,
        pairs[0].destination
      );
      expect(io.copyFile).toHaveBeenNthCalledWith(
        2,
        pairs[1].source,
        pairs[1].destination
      );
    });
  });

  describe('runCopyWorkflow', () => {
    it('delegates browser trees and core root files to the copy helpers', () => {
      const io = {
        directoryExists: jest
          .fn()
          .mockImplementation(target => target !== directories.publicDir),
        createDirectory: jest.fn(),
        removeDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(target => {
          if (target === directories.srcCoreDir)
            return [createFileEntry('root.js')];
          if (target === directories.srcCoreInterpretabilityDir)
            return [createFileEntry('index.js')];
          if (target === directories.srcNodeModulesZodV4Dir)
            return [createDirectoryEntry('classic')];
          if (
            target === posix.join(directories.srcNodeModulesZodV4Dir, 'classic')
          )
            return [createFileEntry('index.js')];
          return [];
        }),
      };
      const consoleLike = { log: jest.fn(), warn: jest.fn() };
      const createFsAdapters = jest.fn(() => io);

      core = createCopyCore({
        console: consoleLike,
        createFsAdapters,
        createPathAdapters,
        projectRoot: directories.projectRoot,
        publicDir: directories.publicDir,
        srcDir: directories.srcDir,
      });

      expect(createPathAdapters).toHaveBeenCalledTimes(2);
      core.runCopyWorkflow();

      expect(createFsAdapters).toHaveBeenCalledTimes(1);
      expect(io.removeDirectory).toHaveBeenCalledWith(directories.publicDir);
      expect(io.directoryExists).toHaveBeenCalledWith(directories.publicDir);
      expect(io.removeDirectory.mock.invocationCallOrder[0]).toBeLessThan(
        io.createDirectory.mock.invocationCallOrder[0]
      );
      expect(consoleLike.log).toHaveBeenCalledWith(
        'Browser files copied successfully!'
      );
      expect(consoleLike.log).toHaveBeenCalledWith(
        'Core browser files copied successfully!'
      );
      expect(consoleLike.log).toHaveBeenCalledWith(
        'Core interpretability files copied successfully!'
      );
      expect(consoleLike.log).toHaveBeenCalledWith(
        'Boundary capabilities copied successfully!'
      );
      expect(consoleLike.log).toHaveBeenCalledWith(
        'Pinned Zod v4 runtime copied successfully!'
      );
      expect(consoleLike.log).toHaveBeenCalledWith(
        'Core root scripts copied successfully!'
      );
      expect(io.readDirEntries).toHaveBeenCalledWith(directories.srcCoreDir);
      expect(io.copyFile).toHaveBeenCalledWith(
        posix.join(directories.srcCoreDir, 'root.js'),
        posix.join(directories.publicCoreDir, 'root.js')
      );
      expect(io.copyFile).toHaveBeenCalledWith(
        posix.join(directories.srcCoreInterpretabilityDir, 'index.js'),
        posix.join(directories.publicCoreInterpretabilityDir, 'index.js')
      );
      expect(io.copyFile).toHaveBeenCalledWith(
        posix.join(directories.srcNodeModulesZodV4Dir, 'classic/index.js'),
        posix.join(directories.publicVendorZodV4Dir, 'classic/index.js')
      );
      expect(core.copyPlannedDirectoryTrees).toEqual(expect.any(Function));
    });
  });
});

describe('createCopyCore file operations', () => {
  let directories;
  let core;
  let createPathAdapters;

  beforeEach(() => {
    directories = createDirectories();
    createPathAdapters = jest.fn(() => posix);
    core = createCopyCore({
      createPathAdapters,
      projectRoot: directories.projectRoot,
      publicDir: directories.publicDir,
      srcDir: directories.srcDir,
    });
  });

  describe('directory handling', () => {
    it('handles directory and file entries', () => {
      const io = {
        directoryExists: jest.fn().mockReturnValue(false),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(dir => {
          if (dir === posix.join(directories.srcToysDir, 'nested')) {
            return [createFileEntry('deep.js')];
          }
          return [];
        }),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };
      const directoryEntry = createDirectoryEntry('nested');
      const fileEntry = createFileEntry('keep.js');
      const directoriesContext = {
        src: directories.srcToysDir,
        dest: directories.publicToysDir,
      };
      const copyContext = { io, messageLogger: logger, copyFile: io.copyFile };

      core.handleDirectoryEntry(
        directoryEntry,
        directoriesContext,
        copyContext
      );

      expect(io.copyFile).toHaveBeenCalledWith(
        posix.join(directories.srcToysDir, 'nested/deep.js'),
        posix.join(directories.publicToysDir, 'nested/deep.js')
      );

      core.handleDirectoryEntry(fileEntry, directoriesContext, copyContext);

      expect(io.copyFile).toHaveBeenCalledWith(
        posix.join(directories.srcToysDir, 'keep.js'),
        posix.join(directories.publicToysDir, 'keep.js')
      );
    });

    it('processes directory entries in order', () => {
      const io = {
        directoryExists: jest.fn().mockReturnValue(true),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn().mockReturnValue([]),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };
      const entries = [createFileEntry('one.js'), createFileEntry('two.js')];
      const directoriesContext = {
        src: directories.srcToysDir,
        dest: directories.publicToysDir,
      };
      const copyContext = { io, messageLogger: logger, copyFile: io.copyFile };

      core.processDirectoryEntries(entries, directoriesContext, copyContext);

      expect(io.copyFile).toHaveBeenCalledTimes(2);
    });

    it('recursively copies directories', () => {
      const entriesMap = new Map();
      entriesMap.set(directories.srcBrowserDir, [createFileEntry('widget.js')]);

      const io = {
        directoryExists: jest
          .fn()
          .mockImplementation(target => target === directories.srcBrowserDir),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(dir => entriesMap.get(dir) ?? []),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };

      core.copyDirRecursive(
        {
          src: directories.srcBrowserDir,
          dest: directories.publicBrowserDir,
        },
        { io, messageLogger: logger, copyFile: io.copyFile }
      );

      expect(io.createDirectory).toHaveBeenCalledWith(
        directories.publicBrowserDir
      );
      expect(io.copyFile).toHaveBeenCalledWith(
        posix.join(directories.srcBrowserDir, 'widget.js'),
        posix.join(directories.publicBrowserDir, 'widget.js')
      );
    });
  });
});

const logicFiles = [
  'logic/core/browser/game/controllerActions.js',
  'logic/core/browser/game/the-commons-of-tomorrow/version.js',
  'logic/core/browser/inputHandlers/fileInputSettings.js',
  'logic/core/browser/section-data.js',
  'logic/core/browser/storageLens.js',
  'logic/core/browser/memoryStorageLens.js',
  'logic/boundary/browser/localStorageLens.js',
  'logic/core/browser/toyLayout.js',
  'logic/core/browser/game/mosslight-valley/combat.js',
  'logic/core/browser/game/mosslight-valley/controls.js',
  'logic/core/browser/game/mosslight-valley/content.js',
  'logic/core/browser/game/mosslight-valley/tileGenerator.js',
  'logic/core/browser/game/mosslight-valley/scenery.js',
  'logic/core/browser/game/mosslight-valley/dialogueRows.js',
  'logic/core/browser/game/mosslight-valley/sprites.js',
  'logic/core/browser/game/mosslight-valley/activities.js',
  'logic/core/browser/game/mosslight-valley/actors.js',
  'logic/core/browser/game/mosslight-valley/world.js',
  'logic/core/browser/game/mosslight-valley/dialogue.js',
  'logic/core/browser/game/mosslight-valley/quests.js',
  'logic/boundary/browser/game/mosslight-valley/audio.js',
  'logic/boundary/browser/game/mosslight-valley/input.js',
  'logic/core/browser/game/simulationCore.js',
  'logic/boundary/nullableObject.js',
  'logic/core/browser/game/threefold/crisisTime.js',
  'logic/boundary/browser/game/threefold/crisis.js',
  'logic/core/browser/game/threefold/outcome.js',
  'logic/boundary/browser/game/chronoflow/tide.js',
  'logic/boundary/browser/game/chronoflow/networkClock.js',
  'logic/boundary/browser/game/chronoflow/flowVisual.js',
  'logic/boundary/browser/game/chronoflow/cellReadout.js',
  'logic/core/browser/game/threefold/episode-values.js',
  'logic/core/browser/game/neon-covenant/recordFromKeys.js',
  'logic/core/browser/game/neon-covenant/infrastructure.js',
  'logic/boundary/browser/game/neon-covenant/infrastructure.js',
  'logic/core/browser/game/neon-covenant/content.js',
  'logic/core/browser/game/neon-covenant/epilogue.js',
  'logic/core/browser/game/neon-covenant/campaign.js',
  'logic/core/browser/game/neon-covenant/distress.js',
  'logic/core/browser/game/neon-covenant/research.js',
  'logic/core/browser/game/neon-covenant/evaluation.js',
  'logic/core/browser/game/neon-covenant/contracts.js',
  'logic/core/browser/game/neon-covenant/operations.js',
  'logic/core/browser/game/neon-covenant/staffProfiles.js',
  'logic/core/browser/game/neon-covenant/planning.js',
  'logic/core/browser/game/neon-covenant/personnel.js',
  'logic/core/browser/game/neon-covenant/incidents.js',
  'logic/core/browser/game/neon-covenant/orientation.js',
  'logic/core/browser/game/neon-covenant/reportPages.js',
  'logic/core/browser/game/neon-covenant/forecast.js',
  'logic/core/browser/game/neon-covenant/scenarios.js',
  'logic/boundary/browser/game/neon-covenant/evaluation.js',
  'logic/boundary/browser/game/neon-covenant/contracts.js',
  'logic/boundary/browser/game/neon-covenant/operations.js',
  'logic/boundary/browser/game/neon-covenant/planning.js',
  'logic/boundary/browser/game/neon-covenant/personnel.js',
  'logic/boundary/browser/game/neon-covenant/incidents.js',
  'logic/boundary/browser/game/neon-covenant/scenarios.js',
  'logic/boundary/browser/game/neon-covenant/research.js',
  'logic/boundary/browser/game/neon-covenant/distress.js',
  'logic/boundary/browser/game/neon-covenant/campaign.js',
  'logic/core/browser/game/neon-covenant/relationshipContent.js',
  'logic/core/browser/game/neon-covenant/operationsContent.js',
  'logic/core/browser/game/neon-covenant/evaluationContent.js',
  'logic/boundary/browser/chat-controller.js',
  'logic/core/browser/chat-failure.js',
  'logic/core/browser/beta.js',
  'logic/core/browser/chat-view.js',
  'logic/core/browser/statsTopStories.js',
  'logic/core/browser/canvasShapes.js',
  'logic/boundary/browser/section-input.js',
  'logic/boundary/browser/realtime-voice.js',
  'logic/core/object-minute-rental-search/search-config.js',
  'logic/core/object-minute-rental-search/timing.js',
  'logic/core/browser/toys/2024-10-02/hello.js',
  'logic/core/browser/toys/2025-03-19/identity.js',
  'logic/boundary/browser/toys/2025-05-15/stringToJsonArray.js',
  'logic/boundary/browser/toys/2026-07-04/jsonCanonicalizer.js',
  'logic/boundary/browser/toys/2026-07-04/jsonParseErrorExplainer.js',
  'logic/core/browser/toys/2026-05-28/memoryResult.js',
  'logic/core/browser/toys/2026-07-30/ledgerBalance.js',
  'logic/boundary/browser/toys/2025-03-21/booleanCoercer.js',
  'logic/boundary/browser/toys/2025-04-16/colorPalette.js',
  'logic/boundary/browser/toys/environment.js',
  'logic/core/browser/toys/2025-04-05/httpRequest.js',
  'logic/core/browser/toys/2026-11-14/paint.js',
  'logic/core/build/process-utils.js',
  'logic/boundary/build/process-inputs.js',
  'logic/boundary/error-reporting/url.js',
];

describe('createCopyCore copy workflows', () => {
  let directories;
  let core;
  let createPathAdapters;

  beforeEach(() => {
    directories = createDirectories();
    createPathAdapters = jest.fn(() => posix);
    core = createCopyCore({
      createPathAdapters,
      projectRoot: directories.projectRoot,
      publicDir: directories.publicDir,
      srcDir: directories.srcDir,
    });
  });

  describe('copy workflows', () => {
    it('reports missing browser and static content directories', () => {
      const io = {
        directoryExists: jest.fn().mockReturnValue(false),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };

      core.copyBrowserTrees(directories, {
        io,
        messageLogger: logger,
        copyFile: io.copyFile,
      });
      core.copyStaticContentTrees(directories, {
        io,
        messageLogger: logger,
        copyFile: io.copyFile,
      });

      expect(logger.warn.mock.calls).toEqual([
        ['Warning: adapters directory not found at src/adapters'],
        ['Warning: browser directory not found at src/browser'],
        ['Warning: core/browser directory not found at src/core/browser'],
        [
          'Warning: core/interpretability directory not found at src/core/interpretability',
        ],
        [
          'Warning: logic/boundary/capabilities directory not found at src/logic/boundary/capabilities',
        ],
        [
          'Warning: core/object-minute-rental-search directory not found at src/core/object-minute-rental-search',
        ],
        [
          'Warning: node_modules/zod/v4 directory not found at node_modules/zod/v4',
        ],
        ['Warning: browser/assets directory not found at src/browser/assets'],
        [
          'Warning: content/blog-media directory not found at src/content/blog-media',
        ],
        ['Warning: content/pages directory not found at src/content/pages'],
      ]);
      expect(logger.info).not.toHaveBeenCalled();
    });

    it('copies root core modules, shared process utilities, and constants', () => {
      const rootEntry = createFileEntry('root.js');
      const testEntry = createFileEntry('root.test.js');
      const directoryEntry = createDirectoryEntry('nested');
      const logicDirs = new Set(
        logicFiles.map(file =>
          posix.dirname(posix.join(directories.srcDir, file))
        )
      );
      const io = {
        directoryExists: jest.fn(
          target =>
            target === directories.srcCoreDir ||
            logicDirs.has(target) ||
            target === posix.join(directories.srcCoreDir, 'constants')
        ),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(target => {
          if (target === directories.srcCoreDir) {
            return [rootEntry, testEntry, directoryEntry];
          }
          return [];
        }),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };

      core.copyCoreRootFiles(directories, {
        io,
        messageLogger: logger,
        copyFile: io.copyFile,
      });
      core.copyCoreConstants(directories, {
        io,
        messageLogger: logger,
        copyFile: io.copyFile,
      });

      expect(io.copyFile).toHaveBeenCalledWith(
        posix.join(directories.srcCoreDir, 'root.js'),
        posix.join(directories.publicCoreDir, 'root.js')
      );
      for (const file of logicFiles) {
        expect(io.copyFile).toHaveBeenCalledWith(
          posix.join(directories.srcDir, file),
          posix.join(directories.publicDir, file)
        );
      }
      expect(logger.info).toHaveBeenCalledWith(
        'Core root scripts copied successfully!'
      );
      expect(logger.info).toHaveBeenCalledWith(
        'Core constants copied successfully!'
      );
      expect(io.createDirectory).toHaveBeenCalledWith(
        posix.join(directories.publicCoreDir, 'constants')
      );
      expect(io.copyFile).not.toHaveBeenCalledWith(
        posix.join(directories.srcCoreDir, 'root.test.js'),
        expect.any(String)
      );
    });

    it('warns when the constants directory is missing', () => {
      const io = {
        directoryExists: jest.fn().mockReturnValue(false),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };

      core.copyCoreConstants(directories, {
        io,
        messageLogger: logger,
        copyFile: io.copyFile,
      });

      expect(logger.warn).toHaveBeenCalledWith(
        'Warning: core/constants directory not found at src/core/constants'
      );
    });

    it('copies nested constants with the caller-provided file copier', () => {
      const source = posix.join(directories.srcCoreDir, 'constants');
      const destination = posix.join(directories.publicCoreDir, 'constants');
      const io = {
        directoryExists: jest.fn(target => target === source),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(target => {
          if (target === source) return [createDirectoryEntry('nested')];
          if (target === posix.join(source, 'nested'))
            return [createFileEntry('palette.js')];
          throw new Error(`Unexpected directory read: ${target}`);
        }),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };
      const copyFile = jest.fn();

      expect(
        core.copyCoreConstants(directories, {
          io,
          messageLogger: logger,
          copyFile,
        })
      ).toBeUndefined();

      expect(copyFile.mock.calls).toEqual([
        [
          posix.join(source, 'nested/palette.js'),
          posix.join(destination, 'nested/palette.js'),
        ],
      ]);
      expect(io.copyFile).not.toHaveBeenCalled();
      expect(logger.info).toHaveBeenCalledWith(
        'Core constants copied successfully!'
      );
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('copies directory trees when they exist', () => {
      const io = {
        directoryExists: jest
          .fn()
          .mockImplementation(target => target === directories.srcBrowserDir),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(target => {
          if (target === directories.srcBrowserDir)
            return [createFileEntry('widget.js')];
          throw new Error(`Unexpected directory read: ${target}`);
        }),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };

      core.copyDirectoryTreeIfExists(
        {
          src: directories.srcBrowserDir,
          dest: directories.publicBrowserDir,
          successMessage: 'Browser files copied successfully!',
          missingMessage: 'missing',
        },
        { io, messageLogger: logger, copyFile: io.copyFile }
      );

      expect(logger.info).toHaveBeenCalledWith(
        'Browser files copied successfully!'
      );
      expect(io.copyFile).toHaveBeenCalledWith(
        posix.join(directories.srcBrowserDir, 'widget.js'),
        posix.join(directories.publicBrowserDir, 'widget.js')
      );

      core.copyDirectoryTreeIfExists(
        {
          src: posix.join(directories.srcDir, 'unknown'),
          dest: posix.join(directories.publicDir, 'unknown'),
          successMessage: "won't happen",
          missingMessage: 'missing message',
        },
        { io, messageLogger: logger, copyFile: io.copyFile }
      );

      expect(logger.warn).toHaveBeenCalledWith('missing message');
    });

    it('copies browser directories when the sources exist', () => {
      const io = {
        directoryExists: jest.fn().mockReturnValue(true),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(dir => {
          if (dir === directories.srcAdaptersDir) {
            return [createFileEntry('allow-effects.js')];
          }
          if (dir === directories.srcBoundaryCapabilitiesDir) {
            return [createFileEntry('index.js')];
          }
          return [];
        }),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };

      core.copyBrowserTrees(directories, {
        io,
        messageLogger: logger,
        copyFile: io.copyFile,
      });

      expect(logger.info).toHaveBeenCalledWith(
        'Shared adapter files copied successfully!'
      );
      expect(logger.info).toHaveBeenCalledWith(
        'Browser files copied successfully!'
      );
      expect(logger.info).toHaveBeenCalledWith(
        'Core browser files copied successfully!'
      );
      expect(logger.info).toHaveBeenCalledWith(
        'Boundary capabilities copied successfully!'
      );
      expect(io.directoryExists).toHaveBeenCalledWith(
        directories.srcAdaptersDir
      );
      expect(io.directoryExists).toHaveBeenCalledWith(
        directories.srcBrowserDir
      );
      expect(io.directoryExists).toHaveBeenCalledWith(
        directories.srcCoreBrowserDir
      );
      expect(io.directoryExists).toHaveBeenCalledWith(
        directories.srcBoundaryCapabilitiesDir
      );
      expect(io.directoryExists).toHaveBeenCalledWith(
        directories.srcCoreObjectMinuteRentalSearchDir
      );
      expect(io.copyFile).toHaveBeenCalledWith(
        posix.join(directories.srcAdaptersDir, 'allow-effects.js'),
        posix.join(directories.publicAdaptersDir, 'allow-effects.js')
      );
      expect(io.copyFile).toHaveBeenCalledWith(
        posix.join(directories.srcBoundaryCapabilitiesDir, 'index.js'),
        posix.join(directories.publicBoundaryCapabilitiesDir, 'index.js')
      );
      expect(logger.info).toHaveBeenCalledWith(
        'Core object-minute rental search files copied successfully!'
      );
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('copies browser assets into the public root', () => {
      const io = {
        directoryExists: jest.fn().mockReturnValue(true),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn().mockReturnValue([]),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };

      core.copyStaticContentTrees(directories, {
        io,
        messageLogger: logger,
        copyFile: io.copyFile,
      });

      expect(io.directoryExists).toHaveBeenCalledWith(
        directories.srcBrowserAssetsDir
      );
      expect(io.copyFile).not.toHaveBeenCalled();
      expect(logger.info).toHaveBeenCalledWith(
        'Browser assets copied successfully!'
      );
      expect(logger.info).toHaveBeenCalledWith(
        'Blog media copied successfully!'
      );
      expect(logger.info).toHaveBeenCalledWith(
        'Content pages copied successfully!'
      );
    });

    it('copies root-level core scripts', () => {
      const entries = [
        createFileEntry('keep.js'),
        createFileEntry('skip.test.js'),
        createDirectoryEntry('nested'),
        createFileEntry('another.js'),
      ];
      const io = {
        directoryExists: jest.fn().mockReturnValue(true),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn().mockReturnValue(entries),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };

      core.copyCoreRootFiles(directories, {
        io,
        messageLogger: logger,
        copyFile: io.copyFile,
      });

      expect(io.copyFile).toHaveBeenNthCalledWith(
        1,
        posix.join(directories.srcCoreDir, 'keep.js'),
        posix.join(directories.publicCoreDir, 'keep.js')
      );
      expect(io.copyFile).toHaveBeenNthCalledWith(
        2,
        posix.join(directories.srcCoreDir, 'another.js'),
        posix.join(directories.publicCoreDir, 'another.js')
      );
      expect(logger.info).toHaveBeenCalledWith(
        'Core root scripts copied successfully!'
      );
    });

    it('skips optional logic modules when their directories are absent', () => {
      const io = {
        directoryExists: jest.fn(path => path === directories.srcCoreDir),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn().mockReturnValue([createFileEntry('keep.js')]),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };

      core.copyCoreRootFiles(directories, {
        io,
        messageLogger: logger,
        copyFile: io.copyFile,
      });

      expect(io.copyFile).toHaveBeenCalledTimes(1);
      expect(logger.info).toHaveBeenCalledWith(
        'Core root scripts copied successfully!'
      );
    });

    it('warns when the core directory is missing', () => {
      const io = {
        directoryExists: jest.fn().mockReturnValue(false),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };

      core.copyCoreRootFiles(directories, {
        io,
        messageLogger: logger,
        copyFile: io.copyFile,
      });

      expect(logger.warn).toHaveBeenCalledWith(
        'Warning: core directory not found at src/core'
      );
      expect(io.copyFile).not.toHaveBeenCalled();
    });

    it('warns when build directory is missing before blog.json copy', () => {
      const io = {
        directoryExists: jest
          .fn()
          .mockImplementation(
            target => target !== posix.join(directories.srcDir, 'build')
          ),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };
      const copyFile = (source, destination, message) =>
        core.copyFileWithDirectories({
          io,
          source,
          destination,
          messageLogger: logger,
          formatPathForLog: core.formatPathForLog,
          ensureDirectoryExists: core.ensureDirectoryExists,
          dirname: posix.dirname,
          message,
        });

      core.copyBlogJson({
        directories,
        copyFile,
        io,
        messageLogger: logger,
        join: posix.join,
        formatPathForLog: core.formatPathForLog,
      });

      expect(logger.warn).toHaveBeenCalledWith(
        'Warning: build directory not found at src/build'
      );
      expect(io.copyFile).not.toHaveBeenCalled();
    });

    it('copies blog.json when build directory exists', () => {
      const io = {
        directoryExists: jest.fn().mockReturnValue(true),
        createDirectory: jest.fn(),
        copyFile: jest.fn(),
        readDirEntries: jest.fn(),
      };
      const logger = { info: jest.fn(), warn: jest.fn() };
      const copyFile = (source, destination, message) =>
        core.copyFileWithDirectories({
          io,
          source,
          destination,
          messageLogger: logger,
          formatPathForLog: core.formatPathForLog,
          ensureDirectoryExists: core.ensureDirectoryExists,
          dirname: posix.dirname,
          message,
        });

      core.copyBlogJson({
        directories,
        copyFile,
        io,
        messageLogger: logger,
        join: posix.join,
        formatPathForLog: core.formatPathForLog,
      });

      expect(io.copyFile).toHaveBeenCalledWith(
        posix.join(directories.srcDir, 'build', 'blog.json'),
        posix.join(directories.publicDir, 'blog.json')
      );
      expect(logger.info).toHaveBeenCalledWith(
        'Blog data copied from src/build/blog.json to public/blog.json'
      );
    });
  });
});

it('keeps content blog data source and published directories paired', () => {
  expect(
    createSharedDirectoryEntries({
      path: posix,
      srcDir: '/project/src',
      publicDir: '/project/public',
    })
  ).toEqual(
    expect.arrayContaining([
      ['srcContentBlogDataDir', '/project/src/content/blog-data'],
      ['publicContentBlogDataDir', '/project/public/content/blog-data'],
    ])
  );
});

it('copies every browser tree into its independently declared public directory', () => {
  const dirs = createDirectories();
  const io = {
    directoryExists: () => true,
    createDirectory: jest.fn(),
    removeDirectory: jest.fn(),
    copyFile: jest.fn(),
    readDirEntries: () => [createFileEntry('witness.js')],
  };
  const core = createCopyCore({
    createPathAdapters: () => posix,
    projectRoot: dirs.projectRoot,
    srcDir: dirs.srcDir,
    publicDir: dirs.publicDir,
  });
  core.copyBrowserTrees(dirs, {
    io,
    messageLogger: { info: jest.fn(), warn: jest.fn() },
    copyFile: io.copyFile,
  });
  expect(io.copyFile.mock.calls).toEqual(
    [
      ['srcAdaptersDir', 'publicAdaptersDir'],
      ['srcBrowserDir', 'publicBrowserDir'],
      ['srcCoreBrowserDir', 'publicCoreBrowserDir'],
      ['srcCoreInterpretabilityDir', 'publicCoreInterpretabilityDir'],
      ['srcBoundaryCapabilitiesDir', 'publicBoundaryCapabilitiesDir'],
      [
        'srcCoreObjectMinuteRentalSearchDir',
        'publicCoreObjectMinuteRentalSearchDir',
      ],
      ['srcNodeModulesZodV4Dir', 'publicVendorZodV4Dir'],
    ].map(([source, target]) => [
      posix.join(dirs[source], 'witness.js'),
      posix.join(dirs[target], 'witness.js'),
    ])
  );
});

it('executes all seven WGS84 asset copies in the actual site workflow', () => {
  const dirs = createDirectories();
  const io = {
    directoryExists: () => true,
    createDirectory: jest.fn(),
    removeDirectory: jest.fn(),
    copyFile: jest.fn(),
    readDirEntries: () => [],
  };
  const core = createCopyCore({
    createPathAdapters: () => posix,
    createFsAdapters: () => io,
    console: { log: jest.fn(), warn: jest.fn() },
    projectRoot: dirs.projectRoot,
    srcDir: dirs.srcDir,
    publicDir: dirs.publicDir,
  });
  core.runCopyWorkflow();
  expect(io.copyFile.mock.calls).toEqual(
    expect.arrayContaining([
      ['/project/src/adapters/wgs84.js', '/project/public/adapters/wgs84.js'],
      [
        '/project/src/logic/boundary/wgs84/coordinates.js',
        '/project/public/logic/boundary/wgs84/coordinates.js',
      ],
      [
        '/project/src/logic/core/wgs84/wgs84.js',
        '/project/public/logic/core/wgs84/wgs84.js',
      ],
      [
        '/project/src/build/assets/wgs84/root.js.txt',
        '/project/public/core/wgs84.js',
      ],
      [
        '/project/src/build/assets/wgs84/index.js.txt',
        '/project/public/core/wgs84/index.js',
      ],
      [
        '/project/src/build/assets/wgs84/math.js.txt',
        '/project/public/core/wgs84/wgs84.js',
      ],
      [
        '/project/src/build/assets/wgs84/toy.js.txt',
        '/project/public/core/browser/toys/2026-08-20/wgs84Distance.js',
      ],
    ])
  );
});
