import { createHeatPumpAssetCopies } from './heat-pump-assets.js';
import { createWgs84AssetCopies } from './wgs84-assets.js';
import {
  buildCopyLogMessage,
  formatPathRelativeToProject,
  forEachMappedEntries,
  runMappedEntries,
} from '../../../core/index.js';
export {
  selectReadablePath,
  formatPathRelativeToProject,
} from '../../../core/index.js';

export const sharedDirectoryPairs = [
  { key: 'Adapters', relativePath: 'adapters', publicRelativePath: 'adapters' },
  { key: 'Browser', relativePath: 'browser', publicRelativePath: 'browser' },
  {
    key: 'CoreBrowser',
    relativePath: 'core/browser',
    publicRelativePath: 'core/browser',
  },
  {
    key: 'CoreInterpretability',
    relativePath: 'core/interpretability',
    publicRelativePath: 'core/interpretability',
  },
  {
    key: 'BoundaryCapabilities',
    relativePath: 'logic/boundary/capabilities',
    publicRelativePath: 'logic/boundary/capabilities',
  },
  {
    key: 'CoreObjectMinuteRentalSearch',
    relativePath: 'core/object-minute-rental-search',
    publicRelativePath: 'core/object-minute-rental-search',
  },
  { key: 'Core', relativePath: 'core', publicRelativePath: 'core' },
  {
    key: 'ContentBlogData',
    relativePath: 'content/blog-data',
    publicRelativePath: 'content/blog-data',
  },
];

const DIRECTORY_TREE_DEFINITIONS = {
  browser: [
    {
      sourceKey: 'srcAdaptersDir',
      destinationKey: 'publicAdaptersDir',
      suffix: '',
      success: 'Shared adapter files copied successfully!',
      missing: 'adapters directory not found',
    },
    {
      sourceKey: 'srcBrowserDir',
      destinationKey: 'publicBrowserDir',
      suffix: '',
      success: 'Browser files copied successfully!',
      missing: 'browser directory not found',
    },
    {
      sourceKey: 'srcCoreBrowserDir',
      destinationKey: 'publicCoreBrowserDir',
      suffix: '',
      success: 'Core browser files copied successfully!',
      missing: 'core/browser directory not found',
    },
    {
      sourceKey: 'srcCoreInterpretabilityDir',
      destinationKey: 'publicCoreInterpretabilityDir',
      suffix: '',
      success: 'Core interpretability files copied successfully!',
      missing: 'core/interpretability directory not found',
    },
    {
      sourceKey: 'srcBoundaryCapabilitiesDir',
      destinationKey: 'publicBoundaryCapabilitiesDir',
      suffix: '',
      success: 'Boundary capabilities copied successfully!',
      missing: 'logic/boundary/capabilities directory not found',
    },
    {
      sourceKey: 'srcCoreObjectMinuteRentalSearchDir',
      destinationKey: 'publicCoreObjectMinuteRentalSearchDir',
      suffix: '',
      success: 'Core object-minute rental search files copied successfully!',
      missing: 'core/object-minute-rental-search directory not found',
    },
    {
      sourceKey: 'srcNodeModulesZodV4Dir',
      destinationKey: 'publicVendorZodV4Dir',
      suffix: '',
      success: 'Pinned Zod v4 runtime copied successfully!',
      missing: 'node_modules/zod/v4 directory not found',
    },
  ],
  constants: [
    {
      sourceKey: 'srcCoreDir',
      destinationKey: 'publicCoreDir',
      suffix: 'constants',
      success: 'Core constants copied successfully!',
      missing: 'core/constants directory not found',
    },
  ],
};

/**
 * Build the directory entry tuples used to configure shared copy locations.
 * @param {{
 *   path: { join: typeof import('path').join },
 *   srcDir: string,
 *   publicDir: string,
 *   pairs?: Array<{
 *     key: string,
 *     relativePath: string,
 *     publicRelativePath?: string,
 *   }>,
 * }} options - Dependencies and configuration.
 * @returns {Array<[string, string]>} Key/path pairs for copy destinations.
 */
export function createSharedDirectoryEntries({
  path: pathDeps,
  srcDir,
  publicDir,
  pairs = sharedDirectoryPairs,
}) {
  const { join } = pathDeps;
  return pairs.flatMap(({ key, relativePath, publicRelativePath }) => {
    const srcKey = `src${key}Dir`;
    const destKey = `public${key}Dir`;
    const srcPath = join(srcDir, relativePath);
    const destinationRelativePath = publicRelativePath ?? relativePath;
    const destPath = join(publicDir, destinationRelativePath);
    return [
      [srcKey, srcPath],
      [destKey, destPath],
    ];
  });
}

/**
 * Build the base directory map used by the copy generator.
 * @param {{ projectRoot: string, srcDir: string, publicDir: string }} baseDirectories
 *   - Base project directories.
 * @param {Array<[string, string]>} sharedDirectoryEntries - Shared directory entries.
 * @returns {Record<string, string>} Directory map with shared source and destination paths.
 */
export function createCopyDirectories(baseDirectories, sharedDirectoryEntries) {
  const { projectRoot, srcDir, publicDir } = baseDirectories;
  const sharedEntries = Object.fromEntries(sharedDirectoryEntries);

  return {
    projectRoot,
    srcDir: srcDir,
    publicDir: `${publicDir}`,
    ...sharedEntries,
  };
}

/**
 * Build the complete directory map for the static-site copy workflow.
 * @param {{
 *   path: { join: typeof import('path').join },
 *   projectRoot: string,
 *   srcDir: string,
 *   publicDir: string,
 * }} options - Path helpers and base project directories.
 * @returns {Record<string, string>} Complete static-site copy directory map.
 */
export function createStaticSiteCopyDirectories(options) {
  const sharedDirectoryEntries = createSharedDirectoryEntries(
    Object.assign(
      {},
      {
        path: { join: options.path.join },
        srcDir: options.srcDir,
        publicDir: options.publicDir,
      }
    )
  );

  return {
    ...createCopyDirectories(
      {
        projectRoot: options.projectRoot,
        srcDir: options.srcDir,
        publicDir: options.publicDir,
      },
      sharedDirectoryEntries
    ),
    srcBrowserAssetsDir: options.path.join(options.srcDir, 'browser', 'assets'),
    srcContentBlogMediaDir: options.path.join(
      options.srcDir,
      'content',
      'blog-media'
    ),
    srcContentPagesDir: options.path.join(options.srcDir, 'content', 'pages'),
    srcNodeModulesZodV4Dir: options.path.join(
      options.projectRoot,
      'node_modules',
      'zod',
      'v4'
    ),
    publicVendorZodV4Dir: options.path.join(
      options.publicDir,
      'vendor',
      'zod',
      'v4'
    ),
  };
}

/**
 * Build a copy workflow logger from a console-like object.
 * @param {{
 *   log: (message: string) => void,
 *   warn: (message: string) => void,
 * }} consoleLike - Console-compatible logging dependency.
 * @returns {{ info: (message: string) => void, warn: (message: string) => void }} Copy workflow logger.
 */
export function createConsoleMessageLogger(consoleLike) {
  return {
    info: message => consoleLike.log(message),
    warn: message => consoleLike.warn(message),
  };
}

/**
 * Determine whether a filename represents a copyable JS module.
 * @param {string} entryName Directory entry name.
 * @returns {boolean} True when the file should be copied.
 */
function isCorrectJsFileEnding(entryName) {
  return entryName.endsWith('.js') && !entryName.endsWith('.test.js');
}

/**
 * Create helpers that orchestrate copying source assets into the public tree.
 * @param {object} options - File system dependencies.
 * @param {() => {
 *   directoryExists: (target: string) => boolean,
 *   createDirectory: (target: string) => void,
 *   removeDirectory: (target: string) => void,
 *   copyFile: (source: string, destination: string) => void,
 *   readDirEntries: (dir: string) => import('fs').Dirent[],
 * }} options.createFsAdapters - Factory for filesystem adapters.
 * @param {() => Pick<typeof import('path'), 'join' | 'dirname' | 'relative'>} options.createPathAdapters
 *   - Path helper factory.
 * @param {{ log: (message: string) => void, warn: (message: string) => void }} options.console
 *   - Injected console-compatible logger.
 * @param {string} options.projectRoot - Project root directory.
 * @param {string} options.publicDir - Public output directory.
 * @param {string} options.srcDir - Source directory.
 * @returns {{
 *   runCopyWorkflow: typeof runCopyWorkflow,
 *   copyBrowserTrees: typeof copyBrowserTrees,
 *   copyCoreRootFiles: typeof copyCoreRootFiles,
 *   copyCoreConstants: typeof copyCoreConstants,
 *   copyStaticContentTrees: typeof copyStaticContentTrees,
 *   copyBlogJson: typeof copyBlogJson,
 *   copyPlannedDirectoryTrees: typeof copyPlannedDirectoryTrees,
 *   copyDirectoryTreeIfExists: typeof copyDirectoryTreeIfExists,
 *   copyDirRecursive: typeof copyDirRecursive,
 *   processDirectoryEntries: typeof processDirectoryEntries,
 *   handleDirectoryEntry: typeof handleDirectoryEntry,
 *   copyFilePairs: typeof copyFilePairs,
 *   copyEntries: typeof copyEntries,
 *   copyFileWithDirectories: typeof copyFileWithDirectories,
 *   ensureDirectoryExists: typeof ensureDirectoryExists,
 *   createCopyPairs: typeof createCopyPairs,
 *   findJsFiles: typeof findJsFiles,
 *   accumulateJsFiles: typeof accumulateJsFiles,
 *   getPossibleNewFiles: typeof getPossibleNewFiles,
 *   getActualNewFiles: typeof getActualNewFiles,
 *   shouldCheckEntry: typeof shouldCheckEntry,
 *   isJsFile: typeof isJsFile,
 *   isCorrectJsFileEnding: typeof isCorrectJsFileEnding,
 *   formatPathForLog: typeof formatPathForLog,
 * }} Copy helper functions with their individual signatures.
 */
export function createCopyCore(options) {
  const pathDeps = options.createPathAdapters();
  const { join, dirname, relative } = pathDeps;
  const dirConfig = createStaticSiteCopyDirectories({
    path: pathDeps,
    projectRoot: options.projectRoot,
    srcDir: options.srcDir,
    publicDir: options.publicDir,
  });

  /**
   * Create copy plans mapping source JS files to their destinations.
   * @param {string[]} files Source file paths.
   * @param {string} sourceRoot Root of the source directory.
   * @param {string} destinationRoot Root of the destination directory.
   * @param {{ join: (from: string, to: string) => string, relative: (from: string, to: string) => string }} [pathHelpers]
   *   Path helper bundle.
   * @returns {Array<{ source: string, destination: string }>} Copy instructions.
   */
  function createCopyPairs(
    files,
    sourceRoot,
    destinationRoot,
    pathHelpers = pathDeps
  ) {
    return files.map(filePath => ({
      source: filePath,
      destination: pathHelpers.join(
        destinationRoot,
        pathHelpers.relative(sourceRoot, filePath)
      ),
    }));
  }

  /**
   * Ensure the destination directory exists before copying files.
   * @param {{ directoryExists: (target: string) => boolean, createDirectory: (target: string) => void }} io Directory management helpers.
   * @param {string} targetDir Directory that must be present.
   * @returns {void}
   */
  function ensureDirectoryExists(io, targetDir) {
    if (!io.directoryExists(targetDir)) {
      io.createDirectory(targetDir);
    }
  }

  /**
   * Check whether a directory entry is a JS file that can be copied.
   * @param {import('fs').Dirent} entry Directory entry to inspect.
   * @returns {boolean} True when the entry is a JS file.
   */
  function isJsFile(entry) {
    return entry.isFile() && isCorrectJsFileEnding(entry.name);
  }

  /**
   * Determine if the entry warrants a recursive or file-level check.
   * @param {import('fs').Dirent} entry Directory entry to test.
   * @returns {boolean} True when the entry should be processed further.
   */
  function shouldCheckEntry(entry) {
    return entry.isDirectory() || isJsFile(entry);
  }

  /**
   * Resolve new files discovered from a directory entry.
   * @param {import('fs').Dirent} entry Directory entry encountered.
   * @param {string} fullPath Absolute path to the entry.
   * @param {(dir: string) => import('fs').Dirent[]} listEntries Directory reader.
   * @returns {string[]} JS file paths sourced from the entry.
   */
  function getActualNewFiles(entry, fullPath, listEntries) {
    if (entry.isDirectory()) {
      return findJsFiles(fullPath, listEntries);
    }
    return [fullPath];
  }

  /**
   * Filter entries that should yield candidate JS files.
   * @param {import('fs').Dirent} entry Directory entry to evaluate.
   * @param {string} fullPath Absolute path to the entry.
   * @param {(dir: string) => import('fs').Dirent[]} listEntries Directory reader.
   * @returns {string[]} Candidate JS file paths.
   */
  function getPossibleNewFiles(entry, fullPath, listEntries) {
    if (shouldCheckEntry(entry)) {
      return getActualNewFiles(entry, fullPath, listEntries);
    }
    return [];
  }

  /**
   * Append JS files discovered from a directory entry.
   * @param {string[]} jsFiles Accumulated JS files.
   * @param {import('fs').Dirent} entry Directory entry to inspect.
   * @param {{ dir: string, listEntries: (dir: string) => import('fs').Dirent[] }} context Directory context.
   * @returns {string[]} Updated list of JS files.
   */
  function accumulateJsFiles(jsFiles, entry, context) {
    const { dir, listEntries } = context;
    const fullPath = join(dir, entry.name);
    const newFiles = getPossibleNewFiles(entry, fullPath, listEntries);
    return jsFiles.concat(newFiles);
  }

  /**
   * Recursively find JS files beneath the provided directory.
   * @param {string} dir Root directory to inspect.
   * @param {(dir: string) => import('fs').Dirent[]} listEntries Directory reader.
   * @returns {string[]} JS file paths discovered within the directory tree.
   */
  function findJsFiles(dir, listEntries) {
    const entries = listEntries(dir);
    return entries.reduce(
      (jsFiles, entry) =>
        accumulateJsFiles(jsFiles, entry, { dir, listEntries }),
      /** @type {string[]} */ ([])
    );
  }

  /**
   * Copy entries using a resolver and bound copy function.
   * @param {Array<{ source: string, destination: string }>} entries Entries to copy.
   * @param {{
   *   directoryExists: (target: string) => boolean,
   *   createDirectory: (target: string) => void,
   *   copyFile: (source: string, destination: string) => void,
   *   readDirEntries: (dir: string) => import('fs').Dirent[],
   * }} io FS adapters.
   * @param {{
   *   resolveMessage: (entry: { source: string, destination: string }) => string,
   *   copyFile: (source: string, destination: string, message?: string) => void,
   * }} options Logger and message builder.
   * @returns {Promise<void>} Copy operation promise.
   */
  async function copyEntries(entries, io, { resolveMessage, copyFile }) {
    await runMappedEntries(
      entries,
      ({ source, destination }) => ({
        source,
        destination,
        message: resolveMessage({ source, destination }),
      }),
      async ({ source, destination, message }) => {
        copyFile(source, destination, message);
      }
    );
  }

  /**
   * Copy a directory entry, recursing into subdirectories as needed.
   * @param {import('fs').Dirent} entry Directory entry to copy.
   * @param {{ src: string, dest: string }} directories Source and destination directory paths.
   * @param {{
   *   io: {
   *     directoryExists: (target: string) => boolean,
   *     createDirectory: (target: string) => void,
   *     removeDirectory: (target: string) => void,
   *     copyFile: (source: string, destination: string) => void,
   *     readDirEntries: (dir: string) => import('fs').Dirent[],
   *   },
   *   messageLogger: { info: (message: string) => void },
   *   copyFile: (source: string, destination: string, message?: string) => void,
   * }} context File system adapters and logger for status updates.
   * @returns {void}
   */
  function handleDirectoryEntry(entry, directories, context) {
    const { src, dest } = directories;
    const srcPath = join(src, entry.name);
    const destPath = join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive({ src: srcPath, dest: destPath }, context);
      return;
    }
    context.copyFile(srcPath, destPath);
  }

  /**
   * Iterate through directory entries and copy each one.
   * @param {import('fs').Dirent[]} entries Directory entries to copy.
   * @param {{ src: string, dest: string }} directories Source and destination directory paths.
   * @param {{
   *   io: {
   *     directoryExists: (target: string) => boolean,
   *     createDirectory: (target: string) => void,
   *     removeDirectory: (target: string) => void,
   *     copyFile: (source: string, destination: string) => void,
   *     readDirEntries: (dir: string) => import('fs').Dirent[],
   *   },
   *   messageLogger: { info: (message: string) => void },
   *   copyFile: (source: string, destination: string, message?: string) => void,
   * }} context File system adapters and logger for status updates.
   * @returns {void}
   */
  function processDirectoryEntries(entries, directories, context) {
    entries.forEach(entry => {
      handleDirectoryEntry(entry, directories, context);
    });
  }

  /**
   * Recursively copy the contents of a directory.
   * @param {{ src: string, dest: string }} directories Source and destination directory paths.
   * @param {{
   *   io: {
   *     directoryExists: (target: string) => boolean,
   *     createDirectory: (target: string) => void,
   *     removeDirectory: (target: string) => void,
   *     copyFile: (source: string, destination: string) => void,
   *     readDirEntries: (dir: string) => import('fs').Dirent[],
   *   },
   *   messageLogger: { info: (message: string) => void },
   *   copyFile: (source: string, destination: string, message?: string) => void,
   * }} context File system adapters and logger for status updates.
   * @returns {void}
   */
  function copyDirRecursive(directories, context) {
    const { src, dest } = directories;
    const { io } = context;
    ensureDirectoryExists(io, dest);
    const entries = io.readDirEntries(src);
    processDirectoryEntries(entries, directories, context);
  }

  // Path formatting is scoped to blog generation.
  /**
   * Format a path for display relative to the project root.
   * @param {string} targetPath - Absolute path to format.
   * @returns {string} Human-friendly relative path.
   */
  function formatPathForLog(targetPath) {
    return formatPathRelativeToProject(
      dirConfig.projectRoot,
      targetPath,
      relative
    );
  }

  /**
   * Copy a directory tree when the source exists, logging missing directories.
   * @param {{
   *   src: string,
   *   dest: string,
   *   successMessage: string,
   *   missingMessage: string,
   * }} plan - Copy plan describing the directory tree.
   * @param {{
   *   io: {
   *     directoryExists: (target: string) => boolean,
   *     createDirectory: (target: string) => void,
   *     removeDirectory: (target: string) => void,
   *     copyFile: (source: string, destination: string) => void,
   *     readDirEntries: (dir: string) => import('fs').Dirent[],
   *   },
   *   messageLogger: { info: (message: string) => void, warn: (message: string) => void },
   *   copyFile: (source: string, destination: string, message?: string) => void,
   * }} context File system adapters, logger, and bound copier.
   * @returns {void}
   */
  function copyDirectoryTreeIfExists(plan, context) {
    if (!context.io.directoryExists(plan.src)) {
      context.messageLogger.warn(plan.missingMessage);
      return;
    }
    copyDirRecursive(
      { src: plan.src, dest: plan.dest },
      {
        io: context.io,
        messageLogger: context.messageLogger,
        copyFile: context.copyFile,
      }
    );
    context.messageLogger.info(plan.successMessage);
  }

  /**
   * Copy a collection of directory tree plans.
   * @param {Array<{
   *   src: string,
   *   dest: string,
   *   successMessage: string,
   *   missingMessage: string,
   * }>} plans Directory tree copy plans.
   * @param {{
   *   io: {
   *     directoryExists: (target: string) => boolean,
   *     createDirectory: (target: string) => void,
   *     removeDirectory: (target: string) => void,
   *     copyFile: (source: string, destination: string) => void,
   *     readDirEntries: (dir: string) => import('fs').Dirent[],
   *   },
   *   messageLogger: { info: (message: string) => void, warn: (message: string) => void },
   *   copyFile: (source: string, destination: string, message?: string) => void,
   * }} context File system adapters, logger, and bound copier.
   * @returns {void}
   */
  function copyPlannedDirectoryTrees(plans, context) {
    forEachMappedEntries(
      plans,
      plan => plan,
      plan => {
        copyDirectoryTreeIfExists(plan, context);
      }
    );
  }

  /**
   * Copy planned directory trees from compact tuples.
   * @param {Array<[string, string, string, string]>} entries Directory plan tuples.
   * @param {{
   *   io: {
   *     directoryExists: (target: string) => boolean,
   *     createDirectory: (target: string) => void,
   *     removeDirectory: (target: string) => void,
   *     copyFile: (source: string, destination: string) => void,
   *     readDirEntries: (dir: string) => import('fs').Dirent[],
   *   },
   *   messageLogger: { info: (message: string) => void, warn: (message: string) => void },
   *   copyFile: (source: string, destination: string, message?: string) => void,
   * }} context File system adapters, logger, and bound copier.
   * @returns {void}
   */
  function copyPlannedDirectoryTreesFromTuples(entries, context) {
    copyPlannedDirectoryTrees(buildDirectoryCopyPlans(entries), context);
  }

  /**
   * Bind a directory plan builder to the shared recursive copy workflow.
   * @param {(dirs: Record<string, string>) => Array<[string, string, string, string]>} buildEntries Directory plan builder.
   * @returns {(dirs: Record<string, string>, context: Parameters<typeof copyPlannedDirectoryTreesFromTuples>[1]) => void} Directory tree copier.
   */
  function createDirectoryTreeCopier(buildEntries) {
    return function copyDirectoryTrees(dirs, context) {
      const entries = buildEntries(dirs);
      copyPlannedDirectoryTreesFromTuples(entries, context);
    };
  }

  /**
   * Build directory copy plans from a compact tuple form.
   * @param {Array<[string, string, string, string]>} entries Directory plan tuples.
   * @returns {Array<{ src: string, dest: string, successMessage: string, missingMessage: string }>} Copy plans.
   */
  function buildDirectoryCopyPlans(entries) {
    return entries.map(([src, dest, successMessage, missingLabel]) => ({
      src,
      dest,
      successMessage,
      missingMessage: `Warning: ${missingLabel} at ${formatPathForLog(src)}`,
    }));
  }

  /**
   * Bind declarative tree definitions to the recursive copy workflow.
   * @param {Parameters<typeof buildConfiguredDirectoryTreePlans>[1]} definitions Named tree definitions.
   * @returns {ReturnType<typeof createDirectoryTreeCopier>} Configured copier.
   */
  function createConfiguredDirectoryTreeCopier(definitions) {
    return createDirectoryTreeCopier(dirs =>
      buildConfiguredDirectoryTreePlans(dirs, definitions)
    );
  }

  /**
   * Materialize directory paths and messages from named tree definitions.
   * @param {Record<string, string>} dirs Directory map.
   * @param {Array<{ sourceKey: string, destinationKey: string, suffix: string, success: string, missing: string }>} definitions Named tree definitions.
   * @returns {Array<[string, string, string, string]>} Directory copy tuples.
   */
  function buildConfiguredDirectoryTreePlans(dirs, definitions) {
    const plans = [];
    for (const definition of definitions) {
      const { sourceKey, destinationKey, suffix, success, missing } =
        definition;
      plans.push(
        createDirectoryCopyPlan(
          resolveTreeDirectory(dirs[sourceKey], suffix),
          resolveTreeDirectory(dirs[destinationKey], suffix),
          success,
          missing
        )
      );
    }
    return plans;
  }

  /**
   * Build the tuple consumed by the configured directory copier.
   * @param {string} source Directory to copy from.
   * @param {string} destination Directory to copy into.
   * @param {string} success Success message.
   * @param {string} missing Missing-directory message.
   * @returns {[string, string, string, string]} Copy plan tuple.
   */
  function createDirectoryCopyPlan(source, destination, success, missing) {
    return [source, destination, success, missing];
  }

  /**
   * Resolve an optional child directory without changing root paths.
   * @param {string} directory Configured directory.
   * @param {string} suffix Optional child directory.
   * @returns {string} Source or destination directory.
   */
  function resolveTreeDirectory(directory, suffix) {
    return suffix ? join(directory, suffix) : directory;
  }

  /**
   * Build the directory copy plans for static content trees.
   * @param {Record<string, string>} dirs Directory map.
   * @returns {Array<[string, string, string, string]>} Static content plan tuples.
   */
  function buildStaticContentTreePlans(dirs) {
    const sources = [
      [
        dirs.srcBrowserAssetsDir,
        'Browser assets copied successfully!',
        'browser/assets directory not found',
      ],
      [
        dirs.srcContentBlogMediaDir,
        'Blog media copied successfully!',
        'content/blog-media directory not found',
      ],
      [
        dirs.srcContentPagesDir,
        'Content pages copied successfully!',
        'content/pages directory not found',
      ],
    ];
    return sources.map(([source, success, missing]) =>
      createDirectoryCopyPlan(source, dirs.publicDir, success, missing)
    );
  }

  /**
   * Copy one or more browser-related directory trees into the public browser directory.
   * @param {Record<string, string>} dirs - Directory map.
   * @param {{
   *   io: {
   *     directoryExists: (target: string) => boolean,
   *     createDirectory: (target: string) => void,
   *     removeDirectory: (target: string) => void,
   *     copyFile: (source: string, destination: string) => void,
   *     readDirEntries: (dir: string) => import('fs').Dirent[],
   *   },
   *   messageLogger: { info: (message: string) => void, warn: (message: string) => void },
   *   copyFile: (source: string, destination: string, message?: string) => void,
   * }} context File system adapters, logger, and bound copier.
   * @returns {void}
   */
  const copyBrowserTrees = createConfiguredDirectoryTreeCopier(
    DIRECTORY_TREE_DEFINITIONS.browser
  );

  /**
   * Copy root-level JavaScript modules from src/core into public/core.
   * @param {Record<string, string>} dirs - Directory map.
   * @param {{
   *   io: {
   *     directoryExists: (target: string) => boolean,
   *     createDirectory: (target: string) => void,
   *     removeDirectory: (target: string) => void,
   *     copyFile: (source: string, destination: string) => void,
   *     readDirEntries: (dir: string) => import('fs').Dirent[],
   *   },
   *   messageLogger: { info: (message: string) => void, warn: (message: string) => void },
   *   copyFile: (source: string, destination: string, message?: string) => void,
   * }} context File system adapters, logger, and bound copier.
   * @returns {void}
   */
  function copyCoreRootFiles(dirs, context) {
    const { io, messageLogger, copyFile } = context;
    if (!io.directoryExists(dirs.srcCoreDir)) {
      messageLogger.warn(
        `Warning: core directory not found at ${formatPathForLog(
          dirs.srcCoreDir
        )}`
      );
      return;
    }

    const entries = io.readDirEntries(dirs.srcCoreDir);
    const rootFiles = entries.filter(
      entry => entry.isFile() && isCorrectJsFileEnding(entry.name)
    );

    rootFiles.forEach(entry => {
      const source = join(dirs.srcCoreDir, entry.name);
      const destination = join(dirs.publicCoreDir, entry.name);
      copyFile(source, destination);
    });

    for (const file of [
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
    ]) {
      const source = join(dirs.srcDir, file);
      if (io.directoryExists(dirname(source)))
        copyFile(source, join(dirs.publicDir, file));
    }

    messageLogger.info('Core root scripts copied successfully!');
  }

  /**
   * Copy the shared core constants directory into the public tree.
   * @param {Record<string, string>} dirs - Directory map.
   * @param {{
   *   io: {
   *     directoryExists: (target: string) => boolean,
   *     createDirectory: (target: string) => void,
   *     removeDirectory: (target: string) => void,
   *     copyFile: (source: string, destination: string) => void,
   *     readDirEntries: (dir: string) => import('fs').Dirent[],
   *   },
   *   messageLogger: { info: (message: string) => void, warn: (message: string) => void },
   *   copyFile: (source: string, destination: string, message?: string) => void,
   * }} context File system adapters, logger, and bound copier.
   * @returns {void}
   */
  const copyCoreConstants = createConfiguredDirectoryTreeCopier(
    DIRECTORY_TREE_DEFINITIONS.constants
  );

  /**
   * Copy generated static content trees into the public root.
   * @param {Record<string, string>} dirs - Directory map.
   * @param {{
   *   io: {
   *     directoryExists: (target: string) => boolean,
   *     createDirectory: (target: string) => void,
   *     removeDirectory: (target: string) => void,
   *     copyFile: (source: string, destination: string) => void,
   *     readDirEntries: (dir: string) => import('fs').Dirent[],
   *   },
   *   messageLogger: { info: (message: string) => void, warn: (message: string) => void },
   *   copyFile: (source: string, destination: string, message?: string) => void,
   * }} context File system adapters, logger, and bound copier.
   * @returns {void}
   */
  const copyStaticContentTrees = createDirectoryTreeCopier(
    buildStaticContentTreePlans
  );

  /**
   * Execute the full copy workflow for the static site.
   * @returns {void}
   */
  function runCopyWorkflow() {
    const dirs = dirConfig;
    const io = options.createFsAdapters();
    const messageLogger = createConsoleMessageLogger(options.console);
    const copyFile =
      /** @type {(source: string, destination: string, message?: string) => void} */ (
        function copyFile(source, destination, message) {
          copyFileWithDirectories({
            io,
            source,
            destination,
            messageLogger,
            formatPathForLog,
            ensureDirectoryExists,
            dirname,
            message,
          });
        }
      );
    io.removeDirectory(dirs.publicDir);
    ensureDirectoryExists(io, dirs.publicDir);
    const copyContext = { io, messageLogger, copyFile };
    copyBrowserTrees(dirs, copyContext);
    copyCoreRootFiles(dirs, copyContext);
    for (const asset of [
      ...createWgs84AssetCopies(dirs.srcDir, dirs.publicDir, join),
      ...createHeatPumpAssetCopies(dirs.srcDir, dirs.publicDir, join),
    ]) {
      copyFile(asset.source, asset.target);
    }
    copyCoreConstants(dirs, { io, messageLogger, copyFile });
    copyStaticContentTrees(dirs, copyContext);
    copyBlogJson({
      directories: dirs,
      copyFile,
      io,
      messageLogger,
      join,
      formatPathForLog,
      ensureDirectoryExists,
      dirname,
    });
  }

  return {
    runCopyWorkflow,
    copyBrowserTrees,
    copyCoreRootFiles,
    copyCoreConstants,
    copyStaticContentTrees,
    copyBlogJson,
    copyPlannedDirectoryTrees,
    copyDirectoryTreeIfExists,
    copyDirRecursive,
    processDirectoryEntries,
    handleDirectoryEntry,
    copyFilePairs,
    copyEntries,
    copyFileWithDirectories,
    ensureDirectoryExists,
    createCopyPairs,
    findJsFiles,
    accumulateJsFiles,
    getPossibleNewFiles,
    getActualNewFiles,
    shouldCheckEntry,
    isJsFile,
    isCorrectJsFileEnding,
    formatPathForLog,
  };
}

/**
 * Copy the generated blog JSON payload from src/build into the public root.
 * @param {{
 *   directories: Record<string, string>,
 *   io: {
 *     directoryExists: (target: string) => boolean,
 *     createDirectory: (target: string) => void,
 *     removeDirectory: (target: string) => void,
 *     copyFile: (source: string, destination: string) => void,
 *     readDirEntries: (dir: string) => import('fs').Dirent[],
 *   },
 *   messageLogger: { info: (message: string) => void, warn: (message: string) => void },
 *   join: typeof import('path').join,
 *   copyFile: (source: string, destination: string, message?: string) => void,
 *   formatPathForLog: (targetPath: string) => string,
 *   ensureDirectoryExists: (
 *     io: {
 *       directoryExists: (target: string) => boolean,
 *       createDirectory: (target: string) => void,
 *       copyFile: (source: string, destination: string) => void,
 *     },
 *     targetDir: string,
 *   ) => void,
 *   dirname: typeof import('path').dirname,
 * }} options Blog copy context.
 * @returns {void}
 */
function copyBlogJson(options) {
  const dirs = options.directories;
  const buildDir = options.join(dirs.srcDir, 'build');
  if (options.io.directoryExists(buildDir)) {
    const source = options.join(buildDir, 'blog.json');
    const destination = options.join(dirs.publicDir, 'blog.json');
    const message = `Blog data copied from ${options.formatPathForLog(source)} to ${options.formatPathForLog(
      destination
    )}`;

    options.copyFile(source, destination, message);
    return;
  }

  options.messageLogger.warn(
    `Warning: build directory not found at ${options.formatPathForLog(buildDir)}`
  );
}

/**
 * Execute a list of copy operations.
 * @param {{
 *   copyPairs: Array<{ source: string, destination: string }>,
 *   io: {
 *     directoryExists: (target: string) => boolean,
 *     createDirectory: (target: string) => void,
 *     copyFile: (source: string, destination: string) => void,
 *   },
 *   messageLogger: { info: (message: string) => void },
 *   copyFile: (source: string, destination: string) => void,
 * }} options Copy operation details.
 * @returns {void}
 */
function copyFilePairs({ copyPairs, copyFile }) {
  copyPairs.forEach(({ source, destination }) => {
    copyFile(source, destination);
  });
}

/**
 * Copy a file and ensure supporting directories exist.
 * @param {{
 *   io: {
 *     directoryExists: (target: string) => boolean,
 *     createDirectory: (target: string) => void,
 *     copyFile: (source: string, destination: string) => void,
 *   },
 *   source: string,
 *   destination: string,
 *   messageLogger: { info: (message: string) => void },
 *   formatPathForLog: (targetPath: string) => string,
 *   ensureDirectoryExists: (
 *     io: {
 *       directoryExists: (target: string) => boolean,
 *       createDirectory: (target: string) => void,
 *       copyFile: (source: string, destination: string) => void,
 *     },
 *     targetDir: string,
 *   ) => void,
 *   dirname: typeof import('path').dirname,
 *   message?: string,
 * }} options File copy configuration.
 * @returns {void}
 */
function copyFileWithDirectories(options) {
  options.ensureDirectoryExists(
    options.io,
    options.dirname(options.destination)
  );
  options.io.copyFile(options.source, options.destination);
  options.messageLogger.info(
    buildCopyLogMessage({
      formatPathForLog: options.formatPathForLog,
      sourceDestination: {
        source: options.source,
        destination: options.destination,
      },
      message: options.message,
    })
  );
}

/**
 * Create a task that copies a single entry.
 * @param {{
 *   io: {
 *     directoryExists: (target: string) => boolean,
 *     createDirectory: (target: string) => void,
 *     copyFile: (source: string, destination: string) => void,
 *   },
 *   messageLogger: { info: (message: string) => void },
 *   resolveMessage: (entry: { source: string, destination: string }) => string,
 *   copyFileWithDirectories: (
 *     io: {
 *       directoryExists: (target: string) => boolean,
 *       createDirectory: (target: string) => void,
 *       copyFile: (source: string, destination: string) => void,
 *     },
 *     options: {
 *       source: string,
 *       destination: string,
 *       messageLogger: { info: (message: string) => void },
 *       message?: string,
 *     }
 *   ) => void,
 * }} options Task factory dependencies.
 * @returns {(entry: { source: string, destination: string }) => Promise<void>} Copy task.
 */
