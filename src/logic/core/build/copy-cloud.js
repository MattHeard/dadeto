import { sharedUtilityFiles, utilityIndexRewrites } from './cloud-utilities.js';
import { createHeatPumpAssetCopies } from './heat-pump-assets.js';
import { createWgs84AssetCopies } from './wgs84-assets.js';
import { createCopyToInfraCore } from './copy.js';
import {
  createAsyncFsAdapters,
  createPathAdapters,
  getCurrentDirectory,
} from '../../../core/index.js';

const errorUrlPath = 'logic/boundary/error-reporting/url.js';

/**
 * @typedef {{
 *   fileURLToPathFn: (moduleUrl:string)=>string,
 *   dirnameFn: (input:string)=>string,
 *   pathModule: Parameters<typeof createPathAdapters>[0],
 *   fsPromisesModule: Parameters<typeof createAsyncFsAdapters>[0],
 *   logger?: {info:(message:string)=>void}
 * }} CloudDependencies
 */
/** @typedef {{source:string,target:string}} AssetCopy */
/**
 * @typedef {{
 *   join: CloudDependencies['pathModule']['join'],
 *   infraDir: string,
 *   srcCloudDir: string,
 *   srcCoreDir: string,
 *   infraFunctionsDir: string,
 *   srcCoreBrowserDir: string,
 *   srcCoreBrowserModerationDir: string,
 *   browserDir: string,
 *   generateStatsGcfSource: string,
 *   commonGcfSource: string,
 *   assignModerationJobGcfSource: string,
 *   browserFileCopies: AssetCopy[],
 *   corsConfigCopies: AssetCopy[],
 *   firestoreCopies: AssetCopy[],
 *   packageFileCopies: AssetCopy[],
 *   assignModerationCoreSource: string,
 *   cloudCoreSource: string,
 *   commonCoreSource: string,
 *   errorReportingSource: string,
 *   expressAppSource: string,
 *   functionCoreLocalCopies: AssetCopy[],
 *   functionCoreBuildCopies: AssetCopy[],
 *   commonCoreCopies: AssetCopy[],
 *   preservedCommonCoreCopies: AssetCopy[],
 *   generateStatsCoreSource: string,
 *   submitNewPageCoreSource: string,
 *   submitModerationRatingCoreSource: string,
 *   submitNewStoryCoreSource: string,
 *   getApiKeyCreditCoreSource: string,
 *   getApiKeyCreditGcfSource: string,
 *   getApiKeyCreditV2GcfSource: string,
 *   hideVariantHtmlCoreSource: string,
 *   hideVariantHtmlGcfSource: string,
 *   markVariantDirtyCoreSource: string,
 *   processNewPageCoreSource: string,
 *   processNewPageGcfSource: string,
 *   processNewStoryCoreSource: string,
 *   processNewStoryGcfSource: string,
 *   updateVariantVisibilityCoreSource: string,
 *   updateVariantVisibilityGcfSource: string,
 *   getModerationVariantCoreSource: string,
 *   getModerationVariantGcfSource: string,
 *   renderContentsCoreSource: string,
 *   renderContentsGcfSource: string,
 *   renderVariantCoreSource: string,
 *   renderVariantGcfSource: string,
 *   reportForModerationCoreSource: string,
 *   reportForModerationGcfSource: string,
 *   firebaseFunctionsCopies: AssetCopy[],
 *   sharedUtilityCopies: AssetCopy[],
 *   preservedSharedUtilityCopies: AssetCopy[],
 * }} CopyCloudPlanValues
 */
/**
 * @typedef {{
 *   join: CloudDependencies['pathModule']['join'],
 *   infraDir: string,
 *   srcCoreDir: string,
 *   srcCloudDir: string,
 *   infraFunctionsDir: string,
 *   srcCoreCloudDir: string,
 *   srcCoreRealtimeDir: string,
 *   srcCoreObjectMinuteRentalSearchDir: string,
 *   srcCoreBrowserDir: string,
 *   browserDir: string,
 * }} DirectoryInputs
 */
/**
 * @typedef {{
 *   join: CloudDependencies['pathModule']['join'],
 *   srcCloudDir: string,
 *   infraFunctionsDir: string,
 *   srcCoreCloudDir: string,
 *   srcCoreDir: string,
 *   functionDirectories: string[],
 *   srcDir: string,
 * }} SourceInputs
 */
/**
 * @typedef {{
 *   join: CloudDependencies['pathModule']['join'],
 *   srcCloudDir: string,
 *   srcCoreCloudDir: string,
 *   srcCoreDir: string,
 *   infraFunctionsDir: string,
 *   infraDir: string,
 *   functionDirectories: string[],
 *   srcDir: string,
 * }} PathInputs
 */

/**
 * Build copy-entry chunk 1.
 * @param {CopyCloudPlanValues} planValues Copy plan values.
 * @returns {Array<{source: string, target: string}>} Copy entries.
 */
function createIndividualFileCopiesPart1(planValues) {
  return [
    {
      source: planValues.join(planValues.browserDir, 'admin.js'),
      target: planValues.join(planValues.infraDir, 'admin.js'),
    },
    {
      source: planValues.join(planValues.browserDir, 'admin-core.js'),
      target: planValues.join(planValues.infraDir, 'admin-core.js'),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(planValues.infraDir, 'commonCore.js'),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(planValues.infraDir, 'core', 'index.js'),
    },
    {
      source: planValues.errorReportingSource,
      target: planValues.join(planValues.infraDir, errorUrlPath),
    },
    {
      source: planValues.expressAppSource,
      target: planValues.join(planValues.infraDir, 'core', 'express-app.js'),
    },
    {
      source: planValues.join(planValues.srcCoreBrowserDir, 'browser-core.js'),
      target: planValues.join(
        planValues.infraDir,
        'core',
        'browser',
        'browser-core.js'
      ),
    },
    {
      source: planValues.join(
        planValues.browserDir,
        'load-static-config-core.js'
      ),
      target: planValues.join(
        planValues.infraDir,
        'load-static-config-core.js'
      ),
    },
    {
      source: planValues.join(
        planValues.srcCoreBrowserModerationDir,
        'authedFetch.js'
      ),
      target: planValues.join(
        planValues.infraDir,
        'core',
        'browser',
        'moderation',
        'authedFetch.js'
      ),
    },
    {
      source: planValues.join(planValues.srcCloudDir, 'firebase-functions.js'),
      target: planValues.join(
        planValues.infraFunctionsDir,
        'firebase-functions.js'
      ),
    },
    {
      source: planValues.errorReportingSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'errors',
        errorUrlPath
      ),
    },
    ...planValues.firebaseFunctionsCopies,
    ...planValues.functionCoreLocalCopies,
    ...planValues.functionCoreBuildCopies,
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(planValues.infraFunctionsDir, 'cloud-core.js'),
    },
    {
      source: planValues.assignModerationCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'assign-moderation-job',
        'assign-moderation-job-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'assign-moderation-job',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.assignModerationCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'assign-moderation-job',
        'assign-moderation-job-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'assign-moderation-job',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'assign-moderation-job',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'assign-moderation-job',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.assignModerationJobGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'assign-moderation-job',
        'assign-moderation-job-gcf.js'
      ),
    },
    {
      source: planValues.generateStatsGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'generate-stats',
        'generate-stats-gcf.js'
      ),
    },
    {
      source: planValues.generateStatsCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'generate-stats',
        'generate-stats-core.js'
      ),
    },
    {
      source: planValues.generateStatsCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'generate-stats',
        'generate-stats-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'generate-stats',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'generate-stats',
        'commonCore.js'
      ),
    },
    {
      source: planValues.expressAppSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'generate-stats',
        'core',
        'express-app.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'generate-stats',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.submitNewPageCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'submit-new-page',
        'submit-new-page-core.js'
      ),
    },
    {
      source: planValues.submitNewPageCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-new-page',
        'submit-new-page-core.js'
      ),
    },
    {
      source: planValues.join(
        planValues.srcCloudDir,
        'submit-new-page',
        'runtime.js'
      ),
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-new-page',
        'runtime.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-new-page',
        'cloud-core.js'
      ),
    },
  ];
}

/**
 * Build copy-entry chunk 2.
 * @param {CopyCloudPlanValues} planValues Copy plan values.
 * @returns {Array<{source: string, target: string}>} Copy entries.
 */
function createIndividualFileCopiesPart2(planValues) {
  return [
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-new-page',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-new-page',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.getApiKeyCreditCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'get-api-key-credit',
        'get-api-key-credit-core.js'
      ),
    },
    {
      source: planValues.getApiKeyCreditCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-api-key-credit',
        'get-api-key-credit-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-api-key-credit',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-api-key-credit',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-api-key-credit',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.getApiKeyCreditGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-api-key-credit',
        'get-api-key-credit-gcf.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-api-key-credit-v2',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-api-key-credit-v2',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-api-key-credit-v2',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.getApiKeyCreditV2GcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-api-key-credit-v2',
        'get-api-key-credit-v2-gcf.js'
      ),
    },
    {
      source: planValues.hideVariantHtmlCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'hide-variant-html',
        'hide-variant-html-core.js'
      ),
    },
    {
      source: planValues.hideVariantHtmlCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'hide-variant-html',
        'hide-variant-html-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'hide-variant-html',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'hide-variant-html',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'hide-variant-html',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.hideVariantHtmlGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'hide-variant-html',
        'hide-variant-html-gcf.js'
      ),
    },
    {
      source: planValues.markVariantDirtyCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'mark-variant-dirty',
        'mark-variant-dirty-core.js'
      ),
    },
    {
      source: planValues.markVariantDirtyCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'mark-variant-dirty',
        'mark-variant-dirty-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'mark-variant-dirty',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'mark-variant-dirty',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'mark-variant-dirty',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.join(
        planValues.srcCloudDir,
        'mark-variant-dirty',
        'mark-variant-dirty-gcf.js'
      ),
      target: planValues.join(
        planValues.infraFunctionsDir,
        'mark-variant-dirty',
        'mark-variant-dirty-gcf.js'
      ),
    },
    {
      source: planValues.processNewPageCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'process-new-page',
        'process-new-page-core.js'
      ),
    },
  ];
}

/**
 * Build copy-entry chunk 3.
 * @param {CopyCloudPlanValues} planValues Copy plan values.
 * @returns {Array<{source: string, target: string}>} Copy entries.
 */
function createIndividualFileCopiesPart3(planValues) {
  return [
    {
      source: planValues.processNewPageCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'process-new-page',
        'process-new-page-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'process-new-page',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'process-new-page',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'process-new-page',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.processNewPageGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'process-new-page',
        'process-new-page-gcf.js'
      ),
    },
    {
      source: planValues.processNewStoryCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'process-new-story',
        'process-new-story-core.js'
      ),
    },
    {
      source: planValues.processNewStoryCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'process-new-story',
        'process-new-story-core.js'
      ),
    },
    {
      source: planValues.processNewPageCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'process-new-story',
        'process-new-page-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'process-new-story',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'process-new-story',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'process-new-story',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.processNewStoryGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'process-new-story',
        'process-new-story-gcf.js'
      ),
    },
    {
      source: planValues.updateVariantVisibilityCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'update-variant-visibility',
        'update-variant-visibility-core.js'
      ),
    },
    {
      source: planValues.updateVariantVisibilityCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'update-variant-visibility',
        'update-variant-visibility-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'update-variant-visibility',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'update-variant-visibility',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'update-variant-visibility',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.updateVariantVisibilityGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'update-variant-visibility',
        'update-variant-visibility-gcf.js'
      ),
    },
    {
      source: planValues.getModerationVariantCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'get-moderation-variant',
        'get-moderation-variant-core.js'
      ),
    },
    {
      source: planValues.getModerationVariantCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-moderation-variant',
        'get-moderation-variant-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-moderation-variant',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-moderation-variant',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-moderation-variant',
        'common-gcf.js'
      ),
    },
  ];
}

/**
 * Build copy-entry chunk 4.
 * @param {CopyCloudPlanValues} planValues Copy plan values.
 * @returns {Array<{source: string, target: string}>} Copy entries.
 */
/**
 * Build individual file copy chunk 41.
 * @param {CopyCloudPlanValues} planValues Copy plan values.
 * @returns {Array<{source: string, target: string}>} Copy entries.
 */
function createIndividualFileCopiesPart41(planValues) {
  return [
    {
      source: planValues.getModerationVariantGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'get-moderation-variant',
        'get-moderation-variant-gcf.js'
      ),
    },
    {
      source: planValues.renderContentsCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'render-contents',
        'render-contents-core.js'
      ),
    },
    {
      source: planValues.renderContentsCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'render-contents',
        'render-contents-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'render-contents',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'render-contents',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'render-contents',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.renderContentsGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'render-contents',
        'render-contents-gcf.js'
      ),
    },
    {
      source: planValues.renderVariantCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'render-variant',
        'render-variant-core.js'
      ),
    },
    {
      source: planValues.renderVariantCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'render-variant',
        'render-variant-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'render-variant',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'render-variant',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'render-variant',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.renderVariantGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'render-variant',
        'render-variant-gcf.js'
      ),
    },
    {
      source: planValues.reportForModerationCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'report-for-moderation',
        'report-for-moderation-core.js'
      ),
    },
    {
      source: planValues.reportForModerationCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'report-for-moderation',
        'report-for-moderation-core.js'
      ),
    },
  ];
}

/**
 * Build individual file copy chunk 42.
 * @param {CopyCloudPlanValues} planValues Copy plan values.
 * @returns {Array<{source: string, target: string}>} Copy entries.
 */
function createIndividualFileCopiesPart42(planValues) {
  return [
    {
      source: planValues.join(
        planValues.srcCoreDir,
        '..',
        'cloud',
        'allow-effects.js'
      ),
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-new-story',
        'allow-effects.js'
      ),
    },
    {
      source: planValues.join(
        planValues.srcCoreDir,
        '..',
        'cloud',
        'allow-effects.js'
      ),
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-new-page',
        'allow-effects.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'report-for-moderation',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'report-for-moderation',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'report-for-moderation',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.reportForModerationGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'report-for-moderation',
        'report-for-moderation-gcf.js'
      ),
    },
    {
      source: planValues.submitModerationRatingCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'submit-moderation-rating',
        'submit-moderation-rating-core.js'
      ),
    },
    {
      source: planValues.submitModerationRatingCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-moderation-rating',
        'submit-moderation-rating-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-moderation-rating',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-moderation-rating',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-moderation-rating',
        'common-gcf.js'
      ),
    },
    {
      source: planValues.submitNewStoryCoreSource,
      target: planValues.join(
        planValues.infraDir,
        'core',
        'cloud',
        'submit-new-story',
        'submit-new-story-core.js'
      ),
    },
    {
      source: planValues.submitNewStoryCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-new-story',
        'submit-new-story-core.js'
      ),
    },
    {
      source: planValues.cloudCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-new-story',
        'cloud-core.js'
      ),
    },
    {
      source: planValues.commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-new-story',
        'commonCore.js'
      ),
    },
    {
      source: planValues.commonGcfSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'submit-new-story',
        'common-gcf.js'
      ),
    },
    ...planValues.browserFileCopies,
    ...planValues.firestoreCopies,
    ...planValues.corsConfigCopies,
    ...planValues.commonCoreCopies,
    ...planValues.preservedCommonCoreCopies,
    ...planValues.sharedUtilityCopies,
    ...planValues.preservedSharedUtilityCopies,
    ...planValues.packageFileCopies,
  ];
}

/**
 * Build all individual file copy entries.
 * @param {CopyCloudPlanValues} planValues Copy plan values.
 * @returns {Array<{source: string, target: string}>} Copy entries.
 */
function createIndividualFileCopies(planValues) {
  return [
    ...createIndividualFileCopiesPart1(planValues),
    ...createIndividualFileCopiesPart2(planValues),
    ...createIndividualFileCopiesPart3(planValues),
    ...createIndividualFileCopiesPart41(planValues),
    ...createIndividualFileCopiesPart42(planValues),
  ];
}

/**
 * Project directory and browser copies.
 * @param {DirectoryInputs} planValues Source paths and capabilities.
 * @returns {{
 *   functionDirectories: typeof functionDirectories,
 *   directoryCopies: typeof directoryCopies,
 *   preservedCloudTreeCopies: typeof preservedCloudTreeCopies,
 *   coreRealtimeCopies: typeof coreRealtimeCopies,
 *   objectMinuteRentalSearchCoreCopy: typeof objectMinuteRentalSearchCoreCopy,
 *   coreBrowserCopies: typeof coreBrowserCopies,
 *   browserFileCopies: typeof browserFileCopies,
 * }} Derived copy values.
 */
function createCopyCloudDirectoryPlan(planValues) {
  const functionDirectories = [
    'chronoflow-time',
    'assign-moderation-job',
    'generate-stats',
    'get-api-key-credit',
    'get-api-key-credit-v2',
    'get-author-uuid-v2',
    'openai-chat',
    'get-moderation-variant',
    'hide-variant-html',
    'mark-variant-dirty',
    'errors',
    'create-checkout-session',
    'billing',
    'billing-purchase-status',
    'payment-webhook',
    'process-new-page',
    'process-new-story',
    'update-variant-visibility',
    'render-contents',
    'realtime-call',
    'render-variant',
    'render-author',
    'report-for-moderation',
    'submit-moderation-rating',
    'submit-new-page',
    'submit-new-story',
    'object-minute-rental-search',
  ];
  const typedFunctionDirectories = functionDirectories;

  const directoryCopies = typedFunctionDirectories.map(name => ({
    source: planValues.join(planValues.srcCloudDir, name),
    target: planValues.join(planValues.infraFunctionsDir, name),
  }));

  const functionSpecificCoreCloudDirectories = typedFunctionDirectories.filter(
    name => name !== 'realtime-call'
  );

  const preservedCloudTreeCopies = [
    ...typedFunctionDirectories.flatMap(name => [
      {
        source: planValues.join(planValues.srcCloudDir, name),
        target: planValues.join(
          planValues.infraFunctionsDir,
          name,
          'cloud',
          name
        ),
      },
      {
        source: planValues.srcCloudDir,
        target: planValues.join(planValues.infraFunctionsDir, name, 'cloud'),
      },
      {
        source: planValues.srcCoreCloudDir,
        target: planValues.join(
          planValues.infraFunctionsDir,
          name,
          'core',
          'cloud'
        ),
      },
    ]),
    ...functionSpecificCoreCloudDirectories.map(name => ({
      source: planValues.join(planValues.srcCoreCloudDir, name),
      target: planValues.join(
        planValues.infraFunctionsDir,
        name,
        'core',
        'cloud',
        name
      ),
    })),
    ...typedFunctionDirectories.flatMap(name => [
      {
        source: planValues.srcCoreBrowserDir,
        target: planValues.join(
          planValues.infraFunctionsDir,
          name,
          'core',
          'browser'
        ),
      },
    ]),
  ];

  const sharedBrowserFiles = [
    'allow-effects.js',
    'authedFetch.js',
    'document.js',
    'googleAuth.js',
    'logging.js',
    'moderate.js',
    'loadStaticConfig.js',
    'moderation/endpoints.js',
    'contentsGoogleAuthModule.js',
    'contentsMenuToggle.js',
    'variantGoogleSignIn.js',
    'variantMenuToggle.js',
    'variantRedirect.js',
    'statsGoogleAuthModule.js',
    'statsTopStories.js',
    'statsMenu.js',
  ];

  const coreRealtimeCopies = [
    {
      source: planValues.srcCoreRealtimeDir,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'realtime-call',
        'cloud',
        'realtime-call',
        'core',
        'realtime'
      ),
    },
    {
      source: planValues.srcCoreCloudDir,
      target: planValues.join(
        planValues.infraFunctionsDir,
        'realtime-call',
        'cloud',
        'realtime-call',
        'core',
        'cloud'
      ),
    },
  ];

  const objectMinuteRentalSearchCoreCopy = {
    source: planValues.srcCoreObjectMinuteRentalSearchDir,
    target: planValues.join(
      planValues.infraFunctionsDir,
      'object-minute-rental-search',
      'core',
      'object-minute-rental-search'
    ),
  };

  const coreBrowserCopies = [
    {
      source: planValues.srcCoreBrowserDir,
      target: planValues.join(planValues.infraDir, 'core', 'browser'),
    },
  ];

  const browserFileCopies = sharedBrowserFiles.map(name => ({
    source: planValues.join(planValues.browserDir, name),
    target: planValues.join(planValues.infraDir, name),
  }));
  return {
    functionDirectories,
    directoryCopies,
    preservedCloudTreeCopies,
    coreRealtimeCopies,
    objectMinuteRentalSearchCoreCopy,
    coreBrowserCopies,
    browserFileCopies,
  };
}

/**
 * Project shared function files.
 * @param {SourceInputs} planValues Source paths and capabilities.
 * @returns {{
 *   corsConfigSource: typeof corsConfigSource,
 *   corsConfigCopies: typeof corsConfigCopies,
 *   firestoreCopies: typeof firestoreCopies,
 *   runtimeDepsDir: typeof runtimeDepsDir,
 *   sharedPackageFiles: typeof sharedPackageFiles,
 *   packageFileCopies: typeof packageFileCopies,
 *   assignModerationCoreSource: typeof assignModerationCoreSource,
 *   cloudCoreSource: typeof cloudCoreSource,
 *   commonCoreSource: typeof commonCoreSource,
 *   errorReportingSource: typeof errorReportingSource,
 *   expressAppSource: typeof expressAppSource,
 *   functionCoreLocalCopies: typeof functionCoreLocalCopies,
 *   commonCoreCopies: typeof commonCoreCopies,
 *   preservedCommonCoreCopies: typeof preservedCommonCoreCopies,
 *   generateStatsCoreSource: typeof generateStatsCoreSource,
 *   submitNewPageCoreSource: typeof submitNewPageCoreSource,
 *   submitModerationRatingCoreSource: typeof submitModerationRatingCoreSource,
 *   submitNewStoryCoreSource: typeof submitNewStoryCoreSource,
 *   getApiKeyCreditCoreSource: typeof getApiKeyCreditCoreSource,
 *   getApiKeyCreditGcfSource: typeof getApiKeyCreditGcfSource,
 *   getApiKeyCreditV2GcfSource: typeof getApiKeyCreditV2GcfSource,
 * }} Derived copy values.
 */
function createCopyCloudSourceCopies(planValues) {
  const typedFunctionDirectories = planValues.functionDirectories;
  const corsConfigSource = planValues.join(
    planValues.srcCloudDir,
    'cors-config.js'
  );

  const corsConfigCopies = typedFunctionDirectories.map(name => ({
    source: corsConfigSource,
    target: planValues.join(
      planValues.infraFunctionsDir,
      name,
      'cors-config.js'
    ),
  }));

  const firestoreCopies = planValues.functionDirectories.map(name => ({
    source: planValues.join(planValues.srcCloudDir, 'firestore.js'),
    target: planValues.join(planValues.infraFunctionsDir, name, 'firestore.js'),
  }));

  const runtimeDepsDir = planValues.join(
    planValues.srcCloudDir,
    'runtime-deps'
  );
  const sharedPackageFiles = ['package.json', 'package-lock.json'];

  const packageFileCopies = planValues.functionDirectories.flatMap(name =>
    sharedPackageFiles.map(file => ({
      source: planValues.join(runtimeDepsDir, file),
      target: planValues.join(planValues.infraFunctionsDir, name, file),
    }))
  );

  const assignModerationCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'assign-moderation-job',
    'assign-moderation-job-core.js'
  );

  const cloudCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'cloud-core.js'
  );
  // Nested imports retain core/index.js. Flat packages reserve index.js for the handler.
  const commonCoreSource = planValues.join(planValues.srcCoreDir, 'index.js');
  const errorReportingSource = planValues.join(planValues.srcDir, errorUrlPath);
  const expressAppSource = planValues.join(
    planValues.srcCoreDir,
    'express-app.js'
  );
  const expressAppDepsSource = planValues.join(
    planValues.srcCoreDir,
    'local',
    'express-app-deps.js'
  );

  const commonCoreCopies = planValues.functionDirectories.map(name => ({
    source: commonCoreSource,
    target: planValues.join(
      planValues.infraFunctionsDir,
      name,
      'commonCore.js'
    ),
  }));

  const functionCoreLocalCopies = planValues.functionDirectories.map(name => ({
    source: expressAppDepsSource,
    target: planValues.join(
      planValues.infraFunctionsDir,
      name,
      'core',
      'local',
      'express-app-deps.js'
    ),
  }));

  const preservedCommonCoreCopies = planValues.functionDirectories.map(
    name => ({
      source: commonCoreSource,
      target: planValues.join(
        planValues.infraFunctionsDir,
        name,
        'core',
        'index.js'
      ),
    })
  );

  const generateStatsCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'generate-stats',
    'generate-stats-core.js'
  );

  const submitNewPageCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'submit-new-page',
    'submit-new-page-core.js'
  );

  const submitModerationRatingCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'submit-moderation-rating',
    'submit-moderation-rating-core.js'
  );

  const submitNewStoryCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'submit-new-story',
    'submit-new-story-core.js'
  );

  const getApiKeyCreditCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'get-api-key-credit',
    'get-api-key-credit-core.js'
  );
  const getApiKeyCreditGcfSource = planValues.join(
    planValues.srcCloudDir,
    'get-api-key-credit',
    'get-api-key-credit-gcf.js'
  );

  const getApiKeyCreditV2GcfSource = planValues.join(
    planValues.srcCloudDir,
    'get-api-key-credit-v2',
    'get-api-key-credit-v2-gcf.js'
  );
  return {
    corsConfigSource,
    corsConfigCopies,
    firestoreCopies,
    runtimeDepsDir,
    sharedPackageFiles,
    packageFileCopies,
    assignModerationCoreSource,
    cloudCoreSource,
    commonCoreSource,
    errorReportingSource,
    expressAppSource,
    functionCoreLocalCopies,
    commonCoreCopies,
    preservedCommonCoreCopies,
    generateStatsCoreSource,
    submitNewPageCoreSource,
    submitModerationRatingCoreSource,
    submitNewStoryCoreSource,
    getApiKeyCreditCoreSource,
    getApiKeyCreditGcfSource,
    getApiKeyCreditV2GcfSource,
  };
}

/**
 * Project cloud entry points and utility dependencies.
 * @param {PathInputs} planValues Source paths and capabilities.
 * @returns {{
 *   hideVariantHtmlCoreSource: typeof hideVariantHtmlCoreSource,
 *   hideVariantHtmlGcfSource: typeof hideVariantHtmlGcfSource,
 *   markVariantDirtyCoreSource: typeof markVariantDirtyCoreSource,
 *   processNewPageCoreSource: typeof processNewPageCoreSource,
 *   processNewPageGcfSource: typeof processNewPageGcfSource,
 *   processNewStoryCoreSource: typeof processNewStoryCoreSource,
 *   processNewStoryGcfSource: typeof processNewStoryGcfSource,
 *   updateVariantVisibilityCoreSource: typeof updateVariantVisibilityCoreSource,
 *   updateVariantVisibilityGcfSource: typeof updateVariantVisibilityGcfSource,
 *   getModerationVariantCoreSource: typeof getModerationVariantCoreSource,
 *   getModerationVariantGcfSource: typeof getModerationVariantGcfSource,
 *   renderContentsCoreSource: typeof renderContentsCoreSource,
 *   renderContentsGcfSource: typeof renderContentsGcfSource,
 *   renderVariantCoreSource: typeof renderVariantCoreSource,
 *   renderVariantGcfSource: typeof renderVariantGcfSource,
 *   reportForModerationCoreSource: typeof reportForModerationCoreSource,
 *   reportForModerationGcfSource: typeof reportForModerationGcfSource,
 *   processNewStoryFunctionDir: typeof processNewStoryFunctionDir,
 *   processNewStoryCoreFile: typeof processNewStoryCoreFile,
 *   firebaseFunctionsCopies: typeof firebaseFunctionsCopies,
 *   sharedUtilityFiles: typeof sharedUtilityFiles,
 *   sharedUtilityCopies: typeof sharedUtilityCopies,
 *   preservedSharedUtilityCopies: typeof preservedSharedUtilityCopies,
 *   functionCoreBuildCopies: typeof functionCoreBuildCopies,
 * }} Derived copy values.
 */
function createCopyCloudSourcePaths(planValues) {
  const hideVariantHtmlCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'hide-variant-html',
    'hide-variant-html-core.js'
  );
  const hideVariantHtmlGcfSource = planValues.join(
    planValues.srcCloudDir,
    'hide-variant-html',
    'hide-variant-html-gcf.js'
  );
  const markVariantDirtyCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'mark-variant-dirty',
    'mark-variant-dirty-core.js'
  );

  const processNewPageCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'process-new-page',
    'process-new-page-core.js'
  );
  const processNewPageGcfSource = planValues.join(
    planValues.srcCloudDir,
    'process-new-page',
    'process-new-page-gcf.js'
  );
  const processNewStoryCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'process-new-story',
    'process-new-story-core.js'
  );
  const processNewStoryGcfSource = planValues.join(
    planValues.srcCloudDir,
    'process-new-story',
    'process-new-story-gcf.js'
  );
  const updateVariantVisibilityCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'update-variant-visibility',
    'update-variant-visibility-core.js'
  );
  const updateVariantVisibilityGcfSource = planValues.join(
    planValues.srcCloudDir,
    'update-variant-visibility',
    'update-variant-visibility-gcf.js'
  );
  const getModerationVariantCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'get-moderation-variant',
    'get-moderation-variant-core.js'
  );
  const getModerationVariantGcfSource = planValues.join(
    planValues.srcCloudDir,
    'get-moderation-variant',
    'get-moderation-variant-gcf.js'
  );
  const renderContentsCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'render-contents',
    'render-contents-core.js'
  );
  const renderContentsGcfSource = planValues.join(
    planValues.srcCloudDir,
    'render-contents',
    'render-contents-gcf.js'
  );
  const renderVariantCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'render-variant',
    'render-variant-core.js'
  );
  const renderVariantGcfSource = planValues.join(
    planValues.srcCloudDir,
    'render-variant',
    'render-variant-gcf.js'
  );
  const reportForModerationCoreSource = planValues.join(
    planValues.srcCoreCloudDir,
    'report-for-moderation',
    'report-for-moderation-core.js'
  );
  const reportForModerationGcfSource = planValues.join(
    planValues.srcCloudDir,
    'report-for-moderation',
    'report-for-moderation-gcf.js'
  );

  const processNewStoryFunctionDir = planValues.join(
    planValues.infraFunctionsDir,
    'process-new-story'
  );
  const processNewStoryCoreFile = planValues.join(
    processNewStoryFunctionDir,
    'process-new-story-core.js'
  );

  const firebaseFunctionsCopies = planValues.functionDirectories.map(name => ({
    source: planValues.join(planValues.srcCloudDir, 'firebase-functions.js'),
    target: planValues.join(
      planValues.infraFunctionsDir,
      name,
      'firebase-functions.js'
    ),
  }));

  const sharedUtilityCopies = planValues.functionDirectories.flatMap(
    functionName =>
      sharedUtilityFiles.map(file => ({
        source: planValues.join(planValues.srcCoreCloudDir, file),
        target: planValues.join(
          planValues.infraFunctionsDir,
          functionName,
          toCopiedUtilityFileName(file)
        ),
      }))
  );

  const preservedSharedUtilityCopies = planValues.functionDirectories.flatMap(
    functionName =>
      sharedUtilityFiles.map(file => ({
        source: planValues.join(planValues.srcCoreCloudDir, file),
        target: planValues.join(
          planValues.infraFunctionsDir,
          functionName,
          'core',
          'cloud',
          toCopiedUtilityFileName(file)
        ),
      }))
  );

  const sessionConfig = 'logic/core/cloud/realtime-call/session-config.js';
  const rootModules = [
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
    'logic/core/browser/game/controllerActions.js',
    'logic/core/browser/game/the-commons-of-tomorrow/version.js',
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
    'logic/core/browser/statsTopStories.js',
    'logic/core/browser/canvasShapes.js',
    'logic/boundary/capabilities/index.js',
    'logic/boundary/browser/toys/2026-07-04/jsonCanonicalizer.js',
    'logic/core/browser/toys/2026-05-28/memoryResult.js',
    'logic/boundary/browser/section-input.js',
    'browser/section-setters.js',
    'logic/core/build/process-utils.js',
    'logic/boundary/build/process-inputs.js',
  ];
  const sharedModules = [
    ...rootModules,
    'logic/core/cloud/billing/dendrite-charge-policy.js',
    'logic/boundary/cloud/observation-window.js',
    'logic/core/cloud/author-response.js',
    'logic/boundary/cloud/idempotency-key.js',
    'logic/boundary/cloud/credit-balance.js',
    'logic/core/cloud/production-origins.js',
    'logic/boundary/cloud/cors-config.js',
    'logic/core/cloud/observation-time.js',
    sessionConfig,
    'logic/boundary/cloud/database-id.js',
  ];
  const functionCoreBuildCopies = planValues.functionDirectories.flatMap(name =>
    sharedModules.map(file => ({
      source: planValues.join(planValues.srcDir, file),
      target: planValues.join(planValues.infraFunctionsDir, name, file),
    }))
  );

  functionCoreBuildCopies.push(
    ...rootModules.map(file => ({
      source: planValues.join(planValues.srcDir, file),
      target: planValues.join(planValues.infraDir, file),
    }))
  );
  functionCoreBuildCopies.push({
    source: planValues.join(planValues.srcDir, sessionConfig),
    target: planValues.join(
      planValues.infraFunctionsDir,
      'realtime-call',
      'cloud',
      'realtime-call',
      sessionConfig
    ),
  });

  /**
   * Map the shared utility filename to its infra destination filename.
   * @param {string} file Shared utility filename.
   * @returns {string} Destination filename.
   */
  function toCopiedUtilityFileName(file) {
    return file;
  }
  return {
    hideVariantHtmlCoreSource,
    hideVariantHtmlGcfSource,
    markVariantDirtyCoreSource,
    processNewPageCoreSource,
    processNewPageGcfSource,
    processNewStoryCoreSource,
    processNewStoryGcfSource,
    updateVariantVisibilityCoreSource,
    updateVariantVisibilityGcfSource,
    getModerationVariantCoreSource,
    getModerationVariantGcfSource,
    renderContentsCoreSource,
    renderContentsGcfSource,
    renderVariantCoreSource,
    renderVariantGcfSource,
    reportForModerationCoreSource,
    reportForModerationGcfSource,
    processNewStoryFunctionDir,
    processNewStoryCoreFile,
    firebaseFunctionsCopies,
    sharedUtilityFiles,
    sharedUtilityCopies,
    preservedSharedUtilityCopies,
    functionCoreBuildCopies,
  };
}

/**
 * Build the cloud file manifest without performing filesystem operations.
 * @param {CloudDependencies} deps Source paths and capabilities.
 * @param {string} moduleUrl URL of the build adapter.
 * @returns {{
 *   projectRoot: typeof projectRoot,
 *   pathAdapters: typeof pathAdapters,
 *   relative: typeof relative,
 *   join: typeof join,
 *   infraFunctionsDir: typeof infraFunctionsDir,
 *   functionDirectories: typeof functionDirectories,
 *   directoryCopies: typeof directoryCopies,
 *   preservedCloudTreeCopies: typeof preservedCloudTreeCopies,
 *   coreRealtimeCopies: typeof coreRealtimeCopies,
 *   objectMinuteRentalSearchCoreCopy: typeof objectMinuteRentalSearchCoreCopy,
 *   coreBrowserCopies: typeof coreBrowserCopies,
 *   individualFileCopies: typeof individualFileCopies,
 *   processNewStoryCoreFile: typeof processNewStoryCoreFile,
 * }} Derived copy values.
 */
function createCopyCloudPlan(deps, moduleUrl) {
  const __dirname = getCurrentDirectory(
    moduleUrl,
    deps.fileURLToPathFn,
    deps.dirnameFn
  );

  const pathAdapters = /** @type {CloudDependencies['pathModule']} */ (
    createPathAdapters(deps.pathModule)
  );
  const { join, resolve, relative } = pathAdapters;

  const projectRoot = resolve(__dirname, '../../..');
  const srcDir = join(projectRoot, 'src');
  const infraDir = resolve(projectRoot, 'infra');
  const srcCloudDir = resolve(srcDir, 'cloud');
  const infraFunctionsDir = resolve(infraDir, 'cloud-functions');
  const srcCoreDir = resolve(srcDir, 'core');
  const srcCoreCloudDir = resolve(srcCoreDir, 'cloud');
  const srcCoreRealtimeDir = resolve(srcCoreDir, 'realtime');
  const srcCoreObjectMinuteRentalSearchDir = resolve(
    srcCoreDir,
    'object-minute-rental-search'
  );
  const srcCoreBrowserDir = resolve(srcCoreDir, 'browser');
  const srcCoreBrowserModerationDir = resolve(srcCoreBrowserDir, 'moderation');
  const browserDir = resolve(srcDir, 'browser');
  const generateStatsGcfSource = join(
    srcCloudDir,
    'generate-stats',
    'generate-stats-gcf.js'
  );
  const commonGcfSource = join(srcCloudDir, 'common-gcf.js');
  const assignModerationJobGcfSource = join(
    srcCloudDir,
    'assign-moderation-job',
    'assign-moderation-job-gcf.js'
  );

  const {
    functionDirectories,
    directoryCopies,
    preservedCloudTreeCopies,
    coreRealtimeCopies,
    objectMinuteRentalSearchCoreCopy,
    coreBrowserCopies,
    browserFileCopies,
  } = createCopyCloudDirectoryPlan({
    join,
    infraDir,
    srcCoreDir,
    srcCloudDir,
    infraFunctionsDir,
    srcCoreCloudDir,
    srcCoreRealtimeDir,
    srcCoreObjectMinuteRentalSearchDir,
    srcCoreBrowserDir,
    browserDir,
  });

  const {
    corsConfigCopies,
    firestoreCopies,
    packageFileCopies,
    assignModerationCoreSource,
    cloudCoreSource,
    commonCoreSource,
    errorReportingSource,
    expressAppSource,
    functionCoreLocalCopies,
    commonCoreCopies,
    preservedCommonCoreCopies,
    generateStatsCoreSource,
    submitNewPageCoreSource,
    submitModerationRatingCoreSource,
    submitNewStoryCoreSource,
    getApiKeyCreditCoreSource,
    getApiKeyCreditGcfSource,
    getApiKeyCreditV2GcfSource,
  } = createCopyCloudSourceCopies({
    srcDir,
    join,
    srcCloudDir,
    infraFunctionsDir,
    srcCoreCloudDir,
    srcCoreDir,
    functionDirectories,
  });

  const {
    hideVariantHtmlCoreSource,
    hideVariantHtmlGcfSource,
    markVariantDirtyCoreSource,
    processNewPageCoreSource,
    processNewPageGcfSource,
    processNewStoryCoreSource,
    processNewStoryGcfSource,
    updateVariantVisibilityCoreSource,
    updateVariantVisibilityGcfSource,
    getModerationVariantCoreSource,
    getModerationVariantGcfSource,
    renderContentsCoreSource,
    renderContentsGcfSource,
    renderVariantCoreSource,
    renderVariantGcfSource,
    reportForModerationCoreSource,
    reportForModerationGcfSource,
    processNewStoryCoreFile,
    firebaseFunctionsCopies,
    sharedUtilityCopies,
    preservedSharedUtilityCopies,
    functionCoreBuildCopies,
  } = createCopyCloudSourcePaths({
    srcDir,
    join,
    srcCloudDir,
    srcCoreCloudDir,
    srcCoreDir,
    infraFunctionsDir,
    infraDir,
    functionDirectories,
  });

  const individualFileCopies = createIndividualFileCopies({
    join,
    infraDir,
    srcCloudDir,
    srcCoreDir,
    infraFunctionsDir,
    srcCoreBrowserDir,
    srcCoreBrowserModerationDir,
    browserDir,
    generateStatsGcfSource,
    commonGcfSource,
    assignModerationJobGcfSource,
    browserFileCopies,
    corsConfigCopies,
    firestoreCopies,
    packageFileCopies,
    assignModerationCoreSource,
    cloudCoreSource,
    commonCoreSource,
    errorReportingSource,
    expressAppSource,
    functionCoreLocalCopies,
    functionCoreBuildCopies,
    commonCoreCopies,
    preservedCommonCoreCopies,
    generateStatsCoreSource,
    submitNewPageCoreSource,
    submitModerationRatingCoreSource,
    submitNewStoryCoreSource,
    getApiKeyCreditCoreSource,
    getApiKeyCreditGcfSource,
    getApiKeyCreditV2GcfSource,
    hideVariantHtmlCoreSource,
    hideVariantHtmlGcfSource,
    markVariantDirtyCoreSource,
    processNewPageCoreSource,
    processNewPageGcfSource,
    processNewStoryCoreSource,
    processNewStoryGcfSource,
    updateVariantVisibilityCoreSource,
    updateVariantVisibilityGcfSource,
    getModerationVariantCoreSource,
    getModerationVariantGcfSource,
    renderContentsCoreSource,
    renderContentsGcfSource,
    renderVariantCoreSource,
    renderVariantGcfSource,
    reportForModerationCoreSource,
    reportForModerationGcfSource,
    firebaseFunctionsCopies,
    sharedUtilityCopies,
    preservedSharedUtilityCopies,
  });
  const typedFunctionDirectories = functionDirectories;
  individualFileCopies.push(
    ...typedFunctionDirectories.map(functionDir => ({
      source: join(srcDir, 'adapters', 'allow-effects.js'),
      target: join(
        infraFunctionsDir,
        functionDir,
        'adapters',
        'allow-effects.js'
      ),
    }))
  );
  individualFileCopies.push(
    ...typedFunctionDirectories.map(functionDir => ({
      source: join(srcCoreDir, 'google-auth-status-asset-version.js'),
      target: join(
        infraFunctionsDir,
        functionDir,
        'core',
        'google-auth-status-asset-version.js'
      ),
    }))
  );
  individualFileCopies.push(
    ...['search-config.js', 'timing.js'].map(file => {
      const folder = 'object-minute-rental-search';
      const asset = join('logic', 'core', folder, file);
      return {
        source: join(srcDir, asset),
        target: join(infraFunctionsDir, folder, asset),
      };
    }),
    ...createHeatPumpAssetCopies(
      srcDir,
      join(infraFunctionsDir, 'object-minute-rental-search'),
      join
    ),
    ...createWgs84AssetCopies(
      srcDir,
      join(infraFunctionsDir, 'object-minute-rental-search'),
      join
    )
  );

  return {
    projectRoot,
    pathAdapters,
    relative,
    join,
    infraFunctionsDir,
    functionDirectories,
    directoryCopies,
    preservedCloudTreeCopies,
    coreRealtimeCopies,
    objectMinuteRentalSearchCoreCopy,
    coreBrowserCopies,
    individualFileCopies,
    processNewStoryCoreFile,
  };
}

/**
 * Execute the cloud infrastructure copy workflow.
 * @param {CloudDependencies} deps Build dependencies.
 * @param {string} moduleUrl URL of the platform adapter.
 * @param {Parameters<typeof createCopyToInfraCore>[0]['parsePlan']} parsePlan File batch decoder.
 * @param {(error: unknown) => void} handleOptionalFileError Platform failure policy.
 * @returns {Promise<void>} Copy workflow completion promise.
 */
export async function runCloudCopy(
  deps,
  moduleUrl,
  parsePlan,
  handleOptionalFileError
) {
  const {
    projectRoot,
    pathAdapters,
    relative,
    join,
    infraFunctionsDir,
    functionDirectories,
    directoryCopies,
    preservedCloudTreeCopies,
    coreRealtimeCopies,
    objectMinuteRentalSearchCoreCopy,
    coreBrowserCopies,
    individualFileCopies,
    processNewStoryCoreFile,
  } = createCopyCloudPlan(deps, moduleUrl);
  const typedFunctionDirectories = functionDirectories;

  const io = createAsyncFsAdapters(deps.fsPromisesModule);

  const logger = deps.logger ?? { info() {} };

  const { runCopyToInfra } = createCopyToInfraCore({
    parsePlan,
    projectRoot,
    path: /** @type {Parameters<typeof createCopyToInfraCore>[0]['path']} */ (
      pathAdapters
    ),
  });

  /**
   * Format an absolute path so log messages show it relative to the project root.
   * @param {string} targetPath - Absolute path being logged.
   * @returns {string} Relative path suitable for log output.
   */
  function formatForLog(targetPath) {
    return relative(projectRoot, targetPath);
  }

  /**
   * Rewrite an import specifier within a file if the original specifier is found.
   * @param {string} filePath - Absolute path to the file whose contents may change.
   * @param {string} from - The import specifier to search for.
   * @param {string} to - The replacement import specifier.
   * @returns {Promise<void>} Promise that resolves once the file has been updated or skipped.
   */
  async function rewriteImport(filePath, from, to) {
    try {
      const original = await io.readFile(filePath, 'utf8');

      const updated = original.replaceAll(from, to);
      if (updated === original) return;

      await io.writeFile(filePath, updated);
      logger.info(
        `Rewrote ${formatForLog(filePath)} import from "${from}" to "${to}"`
      );
    } catch (error) {
      handleOptionalFileError(error);
    }
  }

  /**
   * Rewrite a batch of import specifiers within a file with one read/write cycle.
   * @param {string} filePath - Absolute path to the file whose contents may change.
   * @param {Array<[string, string]>} rewrites - Import specifier replacements.
   * @returns {Promise<void>} Promise that resolves once the file has been updated or skipped.
   */
  async function rewriteImports(filePath, rewrites) {
    try {
      const original = await io.readFile(filePath, 'utf8');
      const updated = rewrites.reduce(
        (content, [from, to]) => content.replaceAll(from, to),
        original
      );

      if (updated === original) {
        return;
      }

      await io.writeFile(filePath, updated);
      logger.info(`Rewrote ${formatForLog(filePath)} imports`);
    } catch (error) {
      handleOptionalFileError(error);
    }
  }

  await runCopyToInfra({
    directoryCopies: [
      ...directoryCopies,
      ...preservedCloudTreeCopies,
      ...coreRealtimeCopies,
      objectMinuteRentalSearchCoreCopy,
      ...coreBrowserCopies,
    ],
    individualFileCopies,
    io,
    messageLogger: logger,
  });

  await Promise.all(
    typedFunctionDirectories.map(async functionDir => {
      const entryPoint = join(infraFunctionsDir, functionDir, 'index.js');
      const nestedEntryPoint = `./cloud/${functionDir}/index.js`;
      const wrapper = `export * from '${nestedEntryPoint}';\n`;
      await io.writeFile(entryPoint, wrapper);
    })
  );

  /** @type {Array<[string, string]>} */
  const cloudFunctionImportRewrites = [
    // Match complete specifiers so unrelated nested index files stay untouched.
    ["'../../core/index.js'", "'./commonCore.js'"],
    ["'../../index.js'", "'./commonCore.js'"],
    ["'../index.js'", "'./commonCore.js'"],
    // Core and common module rewrites
    ['../../core/commonCore.js', './commonCore.js'],
    ['../common-core.js', './commonCore.js'],
    ['../commonCore.js', './commonCore.js'],
    ['../../commonCore.js', './commonCore.js'],
    ['.././commonCore.js', './commonCore.js'],

    // Cloud core rewrites
    ['../core/cloud/cloud-core.js', './cloud-core.js'],
    ['../cloud-core.js', './cloud-core.js'],

    // Firestore and database rewrites
    ['../firestore-helpers.js', './firestore.js'],
    ['../firestore.js', './firestore.js'],

    // Auth rewrites
    ['../auth-helpers.js', './auth-helpers.js'],

    // HTTP and utility rewrites
    ['../http-method-guard.js', './http-method-guard.js'],
    ['../response-utils.js', './response-utils.js'],
    ['../responder-utils.js', './responder-utils.js'],
    ['../allowed-origins.js', './allowed-origins.js'],
    ['../submit-shared.js', './submit-shared.js'],
    ['../allow-effects.js', './allow-effects.js'],

    // Cross-function rewrites
    [
      '../process-new-page/process-new-page-core.js',
      './process-new-page-core.js',
    ],
    ['../generate-stats/generate-stats-core.js', './generate-stats-core.js'],
    ['../submit-new-page/submit-new-page-core.js', './submit-new-page-core.js'],
    [
      '../submit-new-story/submit-new-story-core.js',
      './submit-new-story-core.js',
    ],
    [
      '../assign-moderation-job/assign-moderation-job-core.js',
      './assign-moderation-job-core.js',
    ],

    // Firebase and cors rewrites
    [
      '../../logic/core/cloud/production-origins.js',
      './logic/core/cloud/production-origins.js',
    ],
    [
      '../logic/boundary/cloud/cors-config.js',
      './logic/boundary/cloud/cors-config.js',
    ],
    ['../common-gcf.js', './common-gcf.js'],
    ['../firebase-functions.js', './firebase-functions.js'],
    ['../cors-config.js', './cors-config.js'],
  ];

  /** @type {Array<(functionDir: string) => string>} */
  const cloudFunctionRewriteFilePatterns = [
    functionDir => `${functionDir}-core.js`,
    functionDir => `${functionDir}-gcf.js`,
    () => 'common-gcf.js',
    () => 'common-core.js',
    () => 'cloud-core.js',
    () => 'firebase-functions.js',
    () => 'cors-config.js',
    () => 'firestore.js',
  ];

  await Promise.all(
    typedFunctionDirectories.flatMap(functionDir => {
      const functionDirPath = join(infraFunctionsDir, functionDir);
      return cloudFunctionRewriteFilePatterns.map(pattern =>
        rewriteImports(
          join(functionDirPath, pattern(functionDir)),
          cloudFunctionImportRewrites
        )
      );
    })
  );

  await Promise.all([
    // Specific rewrites for cross-function imports
    rewriteImport(
      join(
        infraFunctionsDir,
        'realtime-call',
        'cloud',
        'realtime-call',
        'index.js'
      ),
      '../../core/realtime/openaiRealtimeCalls.js',
      './core/realtime/openaiRealtimeCalls.js'
    ),
    rewriteImport(
      processNewStoryCoreFile,
      '../process-new-page/process-new-page-core.js',
      './process-new-page-core.js'
    ),
    rewriteImport(
      join(
        infraFunctionsDir,
        'mark-variant-dirty',
        'mark-variant-dirty-core.js'
      ),
      '../cloud-core.js',
      './cloud-core.js'
    ),
    rewriteImport(
      join(infraFunctionsDir, 'payment-webhook', 'startup-effect-adapter.js'),
      '../create-db.js',
      './cloud/create-db.js'
    ),
    ...typedFunctionDirectories.flatMap(name =>
      utilityIndexRewrites.map(file =>
        rewriteImport(
          join(infraFunctionsDir, name, file),
          "'../index.js'",
          "'./commonCore.js'"
        )
      )
    ),
    ...typedFunctionDirectories.map(name =>
      rewriteImports(join(infraFunctionsDir, name, 'commonCore.js'), [
        ["'../logic/", "'./logic/"],
        ["'./browser/validation.js'", "'./core/browser/validation.js'"],
      ])
    ),
  ]);
}
