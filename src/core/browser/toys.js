import { blogKeyHandler } from './inputHandlers/blogKeyHandler.js';
import { realHourlyWageHandler } from './inputHandlers/realHourlyWage.js';
import { textHandler } from './inputHandlers/text.js';
import { textareaHandler } from './inputHandlers/textarea.js';
import { lifeSeedHandler } from './inputHandlers/lifeSeedHandler.js';
import { fileHandler } from './inputHandlers/file.js';
import { numberHandler } from './inputHandlers/number.js';
import { moderatorRatingsHandler } from './inputHandlers/moderatorRatings.js';
import { keyboardCaptureHandler } from './inputHandlers/keyboardCapture.js';
import { mobileControlsHandler } from './inputHandlers/mobileControls.js';
import { mosslightKeypadHandler } from './inputHandlers/mosslightKeypad.js';
import { gamepadCaptureHandler } from './inputHandlers/gamepadCapture.js';
import { joyConMapperHandler } from './inputHandlers/joyConMapper.js';
import {
  objectMinuteAssetHandler,
  possessionRequestHandler,
} from './inputHandlers/objectMinuteForms.js';
import { createPaintElement } from './presenters/paint.js';
import { createCanvasDoodleElement } from './presenters/canvasDoodle.js';
import { createGraphPlotElement } from './presenters/graphPlot.js';
import { createParagraphElement } from './presenters/browserPresentersCore.js';
import {
  createToyLayout,
  swapToySections,
} from '../../logic/core/browser/toyLayout.js';
import {
  createToyLayoutView,
  renderToyLayout,
} from './presenters/toyLayout.js';
import { createLedgerIngestReportElement } from './presenters/ledgerIngest.js';
import { createRealHourlyWageReportElement } from './presenters/realHourlyWage.js';
import { createPrefixedLoggers } from './document.js';
import {
  deepClone,
  safeJsonParse,
  createElementRemover,
  createRemoveListener,
  defaultHandler,
  getInputValue,
  hideAndDisable,
  maybeRemoveFile,
  maybeRemoveNumber,
  maybeRemoveTextarea,
  maybeRemoveDendrite,
  parseJsonOrDefault,
  setInputValue,
  dendritePageHandler,
  dendriteStoryHandler,
  KV_CONTAINER_SELECTOR,
} from './browser-core.js';

/** @typedef {(...args: never[]) => unknown} ToyCallback */

/**
 * Determines whether a value is a key/value pair object.
 * @param {object} pair - Value to check.
 * @returns {boolean} True if pair has a `key` property.
 */
function isKeyValuePair(pair) {
  return 'key' in Object(pair);
}

/**
 * Converts an array of `{key, value}` objects to a plain object.
 * @param {Array<{key: string, value: unknown}>} array - Array to convert.
 * @returns {object} Object with keys mapped to values.
 */
export const convertArrayToKeyValueObject = array => {
  if (!Array.isArray(array)) {
    return {};
  }
  return Object.fromEntries(
    array.filter(isKeyValuePair).map(pair => [pair.key, pair.value ?? ''])
  );
};

const AUTO_SUBMIT_CHECKBOX_SELECTOR = '.auto-submit-checkbox';

/**
 * Normalizes previously stored rows into an object.
 * @param {unknown} existing - Existing rows value.
 * @returns {object} Normalized rows object.
 */
function normalizeExisting(existing) {
  const converters = [
    [Array.isArray, convertArrayToKeyValueObject],
    [value => typeof value === 'object', value => ({ ...value })],
  ];
  const match = converters.find(([check]) => check(existing));
  if (match) {
    return match[1](existing);
  }
  return {};
}

/**
 * Checks if a value is empty or `undefined`.
 * @param {unknown} value - Value to check.
 * @returns {boolean} True if value is blank.
 */
/**
 * Retrieves the current value from DOM utilities if available.
 * @param {object} dom - DOM utilities.
 * @param {HTMLElement} inputElement - Input element whose value is read.
 * @returns {string|undefined} Value reported by the DOM helpers.
 */
function getDomValue(dom, inputElement) {
  const { getValue } = Object(dom);
  if (typeof getValue !== 'function') {
    return undefined;
  }
  return getValue.call(dom, inputElement);
}

/**
 * Selects the first candidate value that is not blank.
 * @param {...unknown} candidates - Values to inspect.
 * @returns {unknown|undefined} The first non-blank candidate.
 */
function pickFirstNonBlank(...candidates) {
  for (const candidate of candidates) {
    if (candidate === '') {
      continue;
    }
    return candidate;
  }
  return undefined;
}

/**
 * Retrieves the JSON string from the input element.
 * @param {object} dom - DOM utilities.
 * @param {HTMLElement} inputElement - Text input element.
 * @returns {string} JSON string to parse.
 */
function getRowsJson(dom, inputElement) {
  const preferredValue = pickFirstNonBlank(
    getInputValue(inputElement),
    getDomValue(dom, inputElement)
  );

  if (preferredValue === '' || preferredValue === undefined) {
    // Stryker disable next-line StringLiteral -- blank row input must parse as an empty object.
    return '{}';
  }
  return preferredValue;
}

/**
 * Parses the existing rows stored in a hidden input field.
 * @param {object} dom - DOM utilities.
 * @param {HTMLInputElement} inputElement - Hidden input containing JSON.
 * @returns {object} Normalized rows object.
 */
export const parseExistingRows = (dom, inputElement) => {
  const jsonToParse = getRowsJson(dom, inputElement);
  const existing = parseJsonOrDefault(jsonToParse, {});
  return normalizeExisting(existing);
};

/**
 * Clears all disposer functions and empties the array.
 * @param {Array<ToyCallback>} disposersArray - Array of disposer functions.
 * @returns {void}
 */
export const clearDisposers = disposersArray => {
  disposersArray.forEach(fn => fn());
  disposersArray.length = 0; // Clear array in place for better performance
};

/**
 * Factory for creating a dispose function.
 * @param {object} config - Configuration object.
 * @param {Array<ToyCallback>} config.disposers - Disposer callbacks.
 * @param {object} config.dom - DOM utilities object.
 * @param {HTMLElement} config.container - Container element to clear.
 * @param {Array} config.rows - Rows array to reset.
 * @returns {ToyCallback} Cleanup function.
 */
export const createDispose = config => {
  const disposers = config.disposers;
  const dom = config.dom;
  const container = config.container;
  const rowData = config.rowData;
  const rows = config.rows;
  return () => {
    clearDisposers(disposers);
    clearDisposeContainer(dom, container);
    resetDisposeRows(rowData, rows);
  };
};

/**
 * Remove all rendered children from the key/value container.
 * @param {{ removeAllChildren: (container: HTMLElement) => void }} dom DOM helpers.
 * @param {HTMLElement} container Key/value container to clear.
 * @returns {void}
 */
function clearDisposeContainer(dom, container) {
  dom.removeAllChildren(container);
}

/**
 * Clear object-backed row data or the legacy rows array in place.
 * @param {{ rows: object, rowTypes: object } | null | undefined} rowData Object-backed key/value state.
 * @param {Array | null | undefined} rows Legacy row state.
 * @returns {void}
 */
function resetDisposeRows(rowData, rows) {
  if (rowData) {
    Object.keys(rowData.rows).forEach(key => delete rowData.rows[key]);
    Object.keys(rowData.rowTypes).forEach(key => delete rowData.rowTypes[key]);
    return;
  }
  if (rows) rows.length = 0;
}

import { createPreElement } from './presenters/pre.js';
import { createCopyToClipboardButtonElement } from './presenters/copyToClipboard.js';
import { createTicTacToeBoardElement } from './presenters/ticTacToeBoard.js';
import { createBattleshipFleetBoardElement } from './presenters/battleshipSolitaireFleet.js';
import { createBattleshipCluesBoardElement } from './presenters/battleshipSolitaireClues.js';
import { createJoyConMappingElement } from './presenters/joyConMapping.js';
import { createRealtimeVoicePrototypeElement } from './presenters/realtimeVoicePrototype.js';

/**
 * Creates a handler for input dropdown changes
 * @param {ToyCallback} onChange - The change handler function
 * @param {object} dom - The DOM utilities object
 * @returns {ToyCallback} The event handler function for input dropdown changes
 */
export const createAddDropdownListener = (onChange, dom) => dropdown => {
  dom.addEventListener(dropdown, 'change', onChange);
};

export const ensureKeyValueInput = (container, textInput, dom) => {
  let kvContainer = dom.querySelector(container, KV_CONTAINER_SELECTOR);
  if (!kvContainer) {
    kvContainer = dom.createElement('div');
    dom.setClassName(kvContainer, KV_CONTAINER_SELECTOR.slice(1));
    const nextSibling = dom.getNextSibling(textInput);
    dom.insertBefore(container, kvContainer, nextSibling);
  }

  const rows = parseExistingRows(dom, textInput);
  const disposers = [];

  const rowData = createRowData(rows);

  const render = createRenderer(dom, disposers, kvContainer)(
    rowData,
    textInput,
    syncHiddenField
  );

  render();

  const dispose = createDispose({
    disposers,
    dom,
    container: kvContainer,
    rowData,
  });
  kvContainer._dispose = dispose;

  return kvContainer;
};

/**
 * Ensure a key/value input UI is displayed.
 * @param {object} dom - DOM helper utilities.
 * @param {HTMLElement} container - Container element for the inputs.
 * @param {HTMLInputElement} textInput - The text input element.
 * @returns {void}
 */
export function handleKVType(dom, container, textInput) {
  maybeRemoveNumber(container, dom);
  maybeRemoveDendrite(container, dom);
  maybeRemoveTextarea(container, dom);
  maybeRemoveFile(container, dom);
  ensureKeyValueInput(container, textInput, dom);
}

/**
 * Main handler for key/value input fields.
 * @param {object} dom - DOM helper utilities.
 * @param {HTMLElement} container - Container element for the inputs.
 * @param {HTMLInputElement} textInput - The text input element.
 * @returns {void}
 */
export function kvHandler(dom, container, textInput) {
  hideAndDisable(textInput, dom);
  handleKVType(dom, container, textInput);
}

const inputHandlersMap = {
  text: textHandler,
  textarea: textareaHandler,
  'life-seed': lifeSeedHandler,
  file: fileHandler,
  number: numberHandler,
  kv: kvHandler,
  'blog-key': blogKeyHandler,
  'real-hourly-wage': realHourlyWageHandler,
  'dendrite-story': dendriteStoryHandler,
  'dendrite-page': dendritePageHandler,
  'moderator-ratings': moderatorRatingsHandler,
  'keyboard-capture': keyboardCaptureHandler,
  'mobile-controls': mobileControlsHandler,
  'mosslight-keypad': mosslightKeypadHandler,
  'gamepad-capture': gamepadCaptureHandler,
  'gamepad-button-mapper': joyConMapperHandler,
  'object-minute-asset': objectMinuteAssetHandler,
  'possession-request': possessionRequestHandler,
  default: defaultHandler,
};

/**
 * Build the row metadata used by the key/value editor.
 * @param {object} rows Stored key/value rows.
 * @returns {{ rows: object, rowTypes: object }} Rows and their initial types.
 */
export function createRowData(rows) {
  return {
    rows,
    rowTypes: Object.fromEntries(Object.keys(rows).map(k => [k, 'string'])),
  };
}

export const toysTestOnly = {
  inputHandlerTypes: Object.keys(inputHandlersMap),
};

// Managed controls are inserted immediately after the backing text input.
// Dispose the complete widget before any handler looks for nested fields.
const removeInputWidget = createElementRemover(
  ':scope > input[type="text"] + *'
);

export const createInputDropdownHandler = dom => {
  return event => {
    const select = dom.getCurrentTarget(event);
    const field = select.closest?.('.value');
    const container = field ?? dom.getParentElement(select);
    const textInput = dom.querySelector(container, 'input[type="text"]');
    const selectValue = dom.getValue(select);

    if (field) {
      removeInputWidget(field, dom);
      if (
        selectValue === 'mobile-controls' ||
        selectValue === 'mosslight-keypad'
      ) {
        hideAndDisable(textInput, dom);
      }
    }

    const handleInput =
      inputHandlersMap[selectValue] || inputHandlersMap.default;
    handleInput(dom, container, textInput);
  };
};

/**
 * Wrap a select control in a visual container that owns the custom arrow.
 * @param {object} options - Configuration options.
 * @param {object} options.dom - DOM helper utilities.
 * @param {HTMLElement} options.selectEl - The select element to wrap.
 * @returns {HTMLElement} The wrapper element containing the select.
 */
const wrapSelectControl = ({ dom, selectEl }) => {
  const wrapper = dom.createElement('span');
  dom.setClassName(wrapper, 'select-wrapper');
  dom.appendChild(wrapper, selectEl);
  return wrapper;
};

/**
 * Creates a component initializer function for setting up intersection observers.
 * @param {ToyCallback} getElement - ToyCallback to get an element by ID
 * @param {ToyCallback} logWarning - ToyCallback to log warnings
 * @param {ToyCallback} createIntersectionObserver - ToyCallback to create an intersection observer
 * @returns {ToyCallback} A function that initializes a component with an intersection observer
 */
export function getComponentInitializer(
  getElement,
  logWarning,
  createIntersectionObserver
) {
  return component => {
    const article = getElement(component.id);
    if (!article) {
      logWarning(
        `Could not find article element with ID: ${component.id} for component initialization.`
      );
      return;
    }
    const observer = createIntersectionObserver(
      article,
      component.modulePath,
      component.functionName
    );
    observer.observe(article);
  };
}

/**
 * Finds the article element containing a dropdown.
 * @param {HTMLElement} dropdown - Dropdown element.
 * @returns {HTMLElement} Article element hosting the dropdown.
 */
function getDropdownArticle(dropdown) {
  return dropdown.closest('article.entry');
}

/**
 * Gets the post id for a dropdown element.
 * @param {HTMLElement} dropdown - Dropdown element.
 * @returns {string} The post id.
 */
function getDropdownPostId(dropdown) {
  const article = getDropdownArticle(dropdown);
  return article.id;
}

/**
 * Updates output based on dropdown selection.
 * @param {HTMLSelectElement} dropdown - Dropdown element.
 * @param {ToyCallback} getData - ToyCallback returning application data.
 * @param {object} dom - DOM utilities.
 */
export function handleDropdownChange(dropdown, getData, dom) {
  const postId = getDropdownPostId(dropdown);
  const selectedValue = dropdown.value;
  const valueContainer = dropdown.closest('.value');
  let parent = null;
  if (valueContainer) {
    parent = dom.querySelector(valueContainer, 'div.output');
  }
  const { output } = getData();
  const content = outputForPostId(output, postId);

  if (parent) {
    setTextContent({ presenterKey: selectedValue, content }, dom, parent);
  }
}

/**
 * Toggle a toy article between normal and focus mode.
 * @param {HTMLElement} button Focus toggle button.
 * @param {object} dom DOM utilities.
 * @returns {void}
 */
export function toggleToyFocusMode(button, dom) {
  const article = button.closest('article.entry');
  if (!article) {
    return;
  }
  const container = article.closest('#container');
  const active = !dom.hasClass(article, 'toy-focus-mode');
  if (active) {
    dom.addClass(article, 'toy-focus-mode');
    if (container) {
      dom.addClass(container, 'toy-focus-mode-host');
    }
    dom.setTextContent(button, 'Exit focus mode');
    return;
  }
  dom.removeClass(article, 'toy-focus-mode');
  if (container) {
    dom.removeClass(container, 'toy-focus-mode-host');
  }
  dom.setTextContent(button, 'Focus mode');
}

/**
 * Dispatch a toy layout button without submitting or recreating its controls.
 * @param {HTMLElement} button - Layout button.
 * @param {object} dom - DOM helpers.
 */
export function toggleToyLayout(button, dom) {
  if (dom.hasClass(button, 'toy-swap-toggle')) {
    toggleToyInputOutput(button, dom);
    return;
  }
  toggleToyFocusMode(button, dom);
}

/** Logical state and retained view bindings for each toy article. */
const toyLayouts = new WeakMap();

/**
 * Update logical section order and project it into the retained view.
 * @param {HTMLElement} button - Swap button.
 * @param {object} dom - DOM helpers.
 */
function toggleToyInputOutput(button, dom) {
  const article = button.closest('article.entry');
  if (!article) return;
  const current = toyLayouts.get(article) || {
    layout: createToyLayout(),
    view: createToyLayoutView(article, button, dom),
  };
  const layout = swapToySections(current.layout);
  toyLayouts.set(article, { layout, view: current.view });
  renderToyLayout(layout, current.view, dom);
}

/**
 * Checks if there is output for a given post id.
 * @param {object} output - Output mapping.
 * @param {string} postId - Post id to check.
 * @returns {boolean} True if output exists.
 */
function hasOutputForPostId(output, postId) {
  return Boolean(output?.[postId]);
}

/**
 * Retrieves output string for a post id.
 * @param {object} output - Output mapping.
 * @param {string} postId - Post id.
 * @returns {string} Output string or empty string.
 */
function outputForPostId(output, postId) {
  if (hasOutputForPostId(output, postId)) {
    return output[postId];
  }
  return '';
}

/**
 * Creates a handler function for output dropdown changes.
 * @param {ToyCallback} handleDropdownChange - The function to handle dropdown changes
 * @param {ToyCallback} getData - ToyCallback to retrieve data
 * @param {object} dom - The DOM utilities object
 * @returns {ToyCallback} An event handler function for dropdown changes
 */
export const createOutputDropdownHandler =
  (handleDropdownChange, getData, dom) => event =>
    handleDropdownChange(event.currentTarget, getData, dom);

// Map of presenter keys to presenter functions
const presentersMap = {
  text: createParagraphElement,
  pre: createPreElement,
  'copy-to-clipboard': createCopyToClipboardButtonElement,
  'canvas-2d': createCanvasDoodleElement,
  paint: createPaintElement,
  'graph-2d': createGraphPlotElement,
  'ledger-ingest': createLedgerIngestReportElement,
  'real-hourly-wage': createRealHourlyWageReportElement,
  'tic-tac-toe': createTicTacToeBoardElement,
  'battleship-solitaire-fleet': createBattleshipFleetBoardElement,
  'battleship-solitaire-clues-presenter': createBattleshipCluesBoardElement,
  'joycon-mapping': createJoyConMappingElement,
  'realtime-voice': createRealtimeVoicePrototypeElement,
};

/**
 * Renders output content using the appropriate presenter.
 * @param {{presenterKey: string, content: string}} output - Output data.
 * @param {object} dom - DOM utilities.
 * @param {HTMLElement} parent - Element to contain the rendered content.
 * @returns {HTMLElement} The rendered child element.
 */
function setTextContent(output, dom, parent) {
  const existing = findPaintSurface(output.presenterKey, dom, parent);
  if (existing) return existing;
  dom.removeAllChildren(parent);
  const presenter = presentersMap[output.presenterKey];
  const child = presenter(output.content, dom);
  dom.appendChild(parent, child);
  return child;
}
/**
 * Keep the live Paint canvas mounted across submit and Auto updates.
 * @param {string} presenterKey Selected output mode.
 * @param {object} dom DOM utilities.
 * @param {HTMLElement} parent Output container.
 * @returns {HTMLElement | null} Existing paint surface, if selected.
 */
function findPaintSurface(presenterKey, dom, parent) {
  if (presenterKey !== 'paint') return null;
  return dom.querySelector(parent, '[data-paint-surface]');
}

/**
 * Creates an error handler for module loading errors.
 * @param {string} modulePath - Path to the module that failed to load.
 * @param {ToyCallback} logError - Error logging function.
 * @returns {ToyCallback} Error handler function.
 */
export function handleModuleError(modulePath, logError) {
  return e => {
    logError(`Error loading module ${modulePath}:`, e);
  };
}

/**
 * Creates a module initializer function to be called when a dynamic import completes.
 * @param {HTMLElement} article - The article element containing the toy.
 * @param {string} functionName - The name of the exported function to use from the module.
 * @param {object} config - Environment and DOM helpers for initialization.
 * @returns {ToyCallback} ToyCallback that takes a module and initializes the interactive component.
 */
export function getModuleInitializer(article, functionName, config) {
  const getProcessing = makeProcessingFunction(functionName);
  const initialize = makeInteractiveInitializer(article, config);
  return module => runModuleInitializer(module, getProcessing, initialize);
}

/**
 * Creates a function that extracts a named export from a module.
 * @param {string} functionName - Name of the export.
 * @returns {ToyCallback} ToyCallback that gets the export from a module.
 */
function makeProcessingFunction(functionName) {
  return function (module) {
    return module[functionName];
  };
}

/**
 * Generates a function that initializes a component with a processing function.
 * @param {HTMLElement} article - Article element hosting the component.
 * @param {object} config - Module configuration.
 * @returns {ToyCallback} Initializer function.
 */
function makeInteractiveInitializer(article, config) {
  return function (processingFunction) {
    initializeInteractiveComponent(article, processingFunction, config);
  };
}

/**
 * Runs the initializer using the processing function from the module.
 * @param {object} module - Loaded module object.
 * @param {ToyCallback} getProcessing - ToyCallback to get processing function.
 * @param {ToyCallback} initialize - Initializer callback.
 */
function runModuleInitializer(module, getProcessing, initialize) {
  const processingFunction = getProcessing(module);
  initialize(processingFunction);
}

/**
 * Dynamically imports a module for an intersection event.
 * @param {object} moduleInfo - Module information including path and article.
 * @param {object} moduleConfig - Configuration for module import.
 */
function importModuleForIntersection(moduleInfo, moduleConfig) {
  const { dom, loggers } = moduleConfig;
  const logError = loggers.logError;
  dom.importModule(
    moduleInfo.modulePath,
    getModuleInitializer(
      moduleInfo.article,
      moduleInfo.functionName,
      moduleConfig
    ),
    handleModuleError(moduleInfo.modulePath, logError)
  );
}

/**
 * Handles an intersection event by importing the module and disconnecting the
 * observer.
 * @param {IntersectionObserver} observer - The observer reporting the entry.
 * @param {{article: HTMLElement, modulePath: string, functionName: string}} moduleInfo -
 *   Information about the module to import.
 * @param {object} moduleConfig - Configuration with DOM helpers and loggers.
 * @returns {void}
 */
function handleIntersectingEntry(observer, moduleInfo, moduleConfig) {
  const { dom, loggers } = moduleConfig;
  const { logInfo } = loggers;
  logInfo(
    'Starting module import for article',
    moduleInfo.article.id,
    'module',
    moduleInfo.modulePath
  );
  importModuleForIntersection(moduleInfo, moduleConfig);
  dom.disconnectObserver(observer);
}

/**
 * Creates a handler for IntersectionObserver entries.
 * @param {{article: HTMLElement, modulePath: string, functionName: string}} moduleInfo -
 *   Module information.
 * @param {object} moduleConfig - Configuration with DOM helpers and loggers.
 * @returns {ToyCallback} Entry handler factory.
 */
function getEntryHandler(moduleInfo, moduleConfig) {
  const { dom } = moduleConfig;
  return observer => entry => {
    if (dom.isIntersecting(entry)) {
      handleIntersectingEntry(observer, moduleInfo, moduleConfig);
    }
  };
}

/**
 * Creates a moduleConfig object from env and dom
 * @param {object} env - Environment including getUuid
 * @param {object} dom - DOM helpers
 * @returns {{globalState: object, createEnvFn: Function, errorFn: Function, fetchFn: (permission: import('../../../types/allow-effects').AllowEffects, url: string) => Promise<Response>, bindEffectBoundary: import('../../../types/allow-effects').AllowEffectsBoundary, loggers: object, dom: object, getUuid: Function}} moduleConfig
 */
export function makeModuleConfig(env, dom) {
  return {
    globalState: env.globalState,
    createEnvFn: env.createEnv,
    errorFn: env.error,
    fetchFn: env.fetch,
    bindEffectBoundary: env.bindEffectBoundary,
    loggers: env.loggers,
    dom,
    getUuid: env.getUuid,
  };
}

/**
 * Create a callback for an IntersectionObserver that handles entries
 * for a specific module.
 * @param {{article: HTMLElement, modulePath: string, functionName: string}} moduleInfo
 *   Information about the module being observed.
 * @param {object} env - Environment containing loggers and other helpers.
 * @param {object} dom - DOM utilities used to create observers.
 * @returns {(entries: IntersectionObserverEntry[], observer: IntersectionObserver) => void}
 *   Observer callback processing each entry.
 */
export function makeObserverCallback(moduleInfo, env, dom) {
  const moduleConfig = makeModuleConfig(env, dom);
  moduleConfig.loggers = createPrefixedLoggers(
    moduleConfig.loggers,
    `[${moduleInfo.article.id}]`
  );
  const handleEntryFactory = getEntryHandler(moduleInfo, moduleConfig);
  return (entries, observer) => {
    const handleEntry = handleEntryFactory(observer);
    entries.forEach(entry => {
      handleEntry(entry);
    });
  };
}

/**
 * Returns a function that creates an IntersectionObserver for an article
 * @param {object} dom - DOM helpers
 * @param {object} env - Environment
 * @returns {ToyCallback} ToyCallback to create an IntersectionObserver
 */
export function makeCreateIntersectionObserver(dom, env) {
  return (article, modulePath, functionName) => {
    const moduleInfo = { article, modulePath, functionName };
    const observerCallback = makeObserverCallback(moduleInfo, env, dom);
    return dom.makeIntersectionObserver(observerCallback);
  };
}

/**
 * Enable controls and update the status message for an interactive component.
 * @param {{inputElement: HTMLInputElement, submitButton: HTMLButtonElement, parent: HTMLElement}} elements -
 *   Elements that make up the interactive component.
 * @param {object} dom - DOM helper object.
 * @param {string} presenterKey - Presenter key to use when rendering output.
 * @returns {void}
 */
export function enableInteractiveControls(elements, dom, presenterKey) {
  enableInteractiveInput(dom, elements.inputElement);
  enableInteractiveInput(dom, elements.submitButton);
  showInteractiveReadyState(dom, elements.parent, presenterKey);
}

/**
 * Enable one input control for an interactive component.
 * @param {{ enable: (element: HTMLElement) => void }} dom DOM helpers.
 * @param {HTMLElement} element Input or submit control to enable.
 * @returns {void}
 */
function enableInteractiveInput(dom, element) {
  dom.enable(element);
}

/**
 * Render the ready message and remove the warning state from the output area.
 * @param {object} dom DOM helpers used by the selected presenter.
 * @param {HTMLElement} parent Output area to update.
 * @param {string} presenterKey Presenter key for rendering the ready message.
 * @returns {void}
 */
function showInteractiveReadyState(dom, parent, presenterKey) {
  setTextContent({ content: 'Ready for input', presenterKey }, dom, parent);
  dom.removeWarning(parent);
}

/**
 * Extracts the response body text.
 * @param {Response} response - The fetch response object.
 * @returns {Promise<string>} Resolves with the response text.
 */
export function getText(response) {
  return response.text();
}

/**
 * Creates a function that displays fetched body text using a presenter.
 * @param {object} dom - DOM helper object.
 * @param {HTMLElement} parent - Parent element to render into.
 * @param {string} presenterKey - Presenter key for rendering output.
 * @returns {ToyCallback} Display callback accepting body text.
 */
export function makeDisplayBody(dom, parent, presenterKey) {
  return body => {
    setTextContent({ content: body, presenterKey }, dom, parent);
  };
}

/**
 * Creates a fetch error handler that logs and displays an error message.
 * @param {object} env - Environment object with dom and errorFn.
 * @param {HTMLElement} parent - Element to display the error in.
 * @param {string} presenterKey - Presenter key for rendering output.
 * @returns {ToyCallback} Error handler callback.
 */
export function getFetchErrorHandler(env, parent, presenterKey) {
  const { dom, errorFn } = env;
  return error => {
    errorFn('Error fetching request URL:', error);
    setTextContent(
      { content: `Error fetching URL: ${error.message}`, presenterKey },
      dom,
      parent
    );
    dom.addWarning(parent);
  };
}

/**
 * Fetches a URL and displays the response body.
 * @param {string} url - The request URL.
 * @param {{fetchFn: (permission: import('../../../types/allow-effects').AllowEffects, url: string) => Promise<Response>, bindEffectBoundary: import('../../../types/allow-effects').AllowEffectsBoundary, dom: object}} env Environment dependencies.
 * @param {{parent: HTMLElement, presenterKey: string}} options - Display options.
 * @returns {void}
 */
export function handleRequestResponse(url, env, options) {
  const { parent, presenterKey } = options;
  const { fetchFn, dom } = env;
  const displayBody = makeDisplayBody(dom, parent, presenterKey);
  const handleFetchError = getFetchErrorHandler(env, parent, presenterKey);
  env
    .bindEffectBoundary(permission => fetchFn(permission, url))
    .then(getText)
    .then(displayBody)
    .catch(handleFetchError);
}

import { isObject } from './common.js';

/**
 * Creates a number input element with the specified value and change handler
 * @param {string} value - The initial value for the input
 * @param {ToyCallback} onChange - The callback to execute when the input value changes
 * @param {object} dom - The DOM utilities object
 * @returns {HTMLInputElement} The created number input element
 */

/**
 * Check whether a value contains a `request` field.
 * @param {object} val - Value to inspect.
 * @returns {boolean} `true` if `val.request` exists.
 */
function hasRequestField(val) {
  return Object.hasOwn(val, 'request');
}

/**
 * Check whether a value contains a request with a string URL.
 * @param {object} val - Value to inspect.
 * @returns {boolean} `true` if `val.request.url` is a string.
 */
function hasStringUrl(val) {
  return val.request && typeof val.request.url === 'string';
}

/**
 * Checks if a key is unique and non-empty.
 * @param {string} key - Key to validate.
 * @param {object} rows - Current rows map.
 * @returns {boolean} True if the key is unique and not blank.
 */
function isUniqueNonEmpty(key, rows) {
  if (key === '') {
    return false;
  }
  return !(key in rows);
}

/**
 * Migrate an entry to a new key if the key is unique and non-empty.
 * @param {string} prevKey - Current key.
 * @param {string} newKey - Proposed new key.
 * @param {object} rowData - Map of row values by key.
 * @returns {boolean} Whether the row was migrated.
 */
function migrateRowIfValid(prevKey, newKey, rowData) {
  if (isUniqueNonEmpty(newKey, rowData.rows)) {
    rowData.rows[newKey] = rowData.rows[prevKey];
    rowData.rowTypes[newKey] = rowData.rowTypes[prevKey] ?? 'string';
    delete rowData.rows[prevKey];
    delete rowData.rowTypes[prevKey];
    return true;
  }
  return false;
}

/**
 * Creates an input handler for key changes.
 * @param {object} options - Configuration.
 * @param {object} options.dom - DOM utilities.
 * @param {HTMLInputElement} options.textInput - Hidden JSON field.
 * @param {object} options.rowData - Row data object containing rows and rowTypes.
 * @param {ToyCallback} options.syncHiddenField - Syncs the hidden field.
 * @returns {ToyCallback} Event handler for key input.
 */
export function createKeyInputHandler(options) {
  const { dom, textInput, rowData, syncHiddenField } = options;
  const effectiveRowData = rowData ?? { rows: {}, rowTypes: {} };
  return e => {
    const keyEl = dom.getCurrentTarget(e);
    const prevKey = dom.getDataAttribute(keyEl, 'prevKey');
    const newKey = dom.getTargetValue(e);

    // If nothing changed, just keep the hidden JSON fresh.
    if (newKey === prevKey) {
      syncHiddenField(textInput, effectiveRowData, dom);
      return;
    }

    if (migrateRowIfValid(prevKey, newKey, effectiveRowData)) {
      dom.setDataAttribute(keyEl, 'prevKey', newKey);
      const valueEl = dom.getNextSibling?.(keyEl);
      if (valueEl) dom.setDataAttribute(valueEl, 'prevKey', newKey);
    }
    syncHiddenField(textInput, effectiveRowData, dom);
  };
}

/**
 * Creates a value input event handler for a key-value row.
 * @param {object} options - Configuration.
 * @param {object} options.dom - DOM utilities.
 * @param {HTMLInputElement} options.textInput - Hidden JSON input.
 * @param {object} options.rowData - Row data object containing rows and rowTypes.
 * @param {ToyCallback} options.syncHiddenField - Updates the hidden field.
 * @returns {ToyCallback} The event handler.
 */
export function createValueInputHandler(options) {
  const { dom, textInput, rowData, syncHiddenField } = options;
  const effectiveRowData = rowData ?? { rows: {}, rowTypes: {} };
  return e => {
    const valueEl = dom.getCurrentTarget(e);
    const rowKey = dom.getDataAttribute(valueEl, 'prevKey'); // kept in sync by onKey
    effectiveRowData.rows[rowKey] = dom.getTargetValue(e);
    syncHiddenField(textInput, effectiveRowData, dom);
  };
}

/**
 * Creates a key input element with event listeners
 * @param {object} options - ToyCallback options
 * @param {object} options.dom - The DOM utilities object
 * @param {string} options.key - The initial key value
 * @param {ToyCallback} options.onKey - Key input event handler
 * @param {Array<ToyCallback>} options.disposers - Array to store cleanup functions
 * @returns {HTMLInputElement} The created key input element
 */
export const createKeyElement = ({ dom, key, onKey, disposers }) => {
  const keyEl = dom.createElement('input');
  dom.setType(keyEl, 'text');
  dom.setPlaceholder(keyEl, 'Key');
  dom.setValue(keyEl, key);
  // store the current key so we can track renames without re‑rendering
  dom.setDataAttribute(keyEl, 'prevKey', key);

  dom.addEventListener(keyEl, 'input', onKey);
  const removeKeyListener = createRemoveListener({
    dom,
    el: keyEl,
    event: 'input',
    handler: onKey,
  });
  disposers.push(removeKeyListener);

  return keyEl;
};

/**
 * Creates a value input element with event listeners
 * @param {object} options - ToyCallback options
 * @param {object} options.dom - The DOM utilities object
 * @param {string} options.value - The initial value
 * @param {ToyCallback} options.onValue - Value input event handler
 * @param {Array<ToyCallback>} options.disposers - Array to store cleanup functions
 * @returns {HTMLInputElement} The created value input element
 */
export const createValueElement = ({ dom, value, onValue, disposers }) => {
  const valueEl = dom.createElement('input');
  dom.setType(valueEl, 'text');
  dom.setPlaceholder(valueEl, 'Value');
  dom.setValue(valueEl, value);

  dom.addEventListener(valueEl, 'input', onValue);
  const removeValueListener = createRemoveListener({
    dom,
    el: valueEl,
    event: 'input',
    handler: onValue,
  });
  disposers.push(removeValueListener);

  return valueEl;
};

const TYPE_OPTIONS = ['string', 'number', 'boolean', 'json'];

/**
 * Create a toggle button that shows and hides the type select element.
 * @param {object} options - Configuration options.
 * @param {object} options.dom - DOM helper utilities.
 * @param {HTMLElement} options.typeSelectEl - The type select element to toggle.
 * @param {Array<ToyCallback>} options.disposers - Array to register cleanup functions.
 * @returns {HTMLElement} The toggle button element.
 */
export const createTypeToggleButton = ({ dom, typeSelectEl, disposers }) => {
  const btn = dom.createElement('button');
  dom.setType(btn, 'button');
  dom.setTextContent(btn, '\u25be');
  btn.ariaLabel = 'Value type';
  btn.ariaExpanded = 'false';
  dom.addClass(btn, 'kv-type-toggle');
  dom.hide(typeSelectEl);

  let hidden = true;

  const onToggle = () => {
    if (hidden) {
      dom.reveal(typeSelectEl);
    } else {
      dom.hide(typeSelectEl);
    }

    hidden = !hidden;
    btn.ariaExpanded = String(!hidden);
    dom.setTextContent(btn, hidden ? '▾' : '▴');
  };

  dom.addEventListener(btn, 'click', onToggle);
  const removeToggleListener = createRemoveListener({
    dom,
    el: btn,
    event: 'click',
    handler: onToggle,
  });
  disposers.push(removeToggleListener);

  return btn;
};

/**
 * Create the type selector <select> element for a kv row.
 * @param {object} options - Configuration options.
 * @param {object} options.dom - DOM helper utilities.
 * @param {string} options.currentType - Current row type.
 * @param {ToyCallback} options.onChange - Type selection change handler.
 * @param {Array<ToyCallback>} options.disposers - Array to register cleanup functions.
 * @returns {HTMLElement} The type select element.
 */
export const createTypeElement = ({
  dom,
  currentType,
  onChange,
  disposers,
}) => {
  const selectEl = dom.createElement('select');
  dom.addClass(selectEl, 'kv-type');

  TYPE_OPTIONS.forEach(opt => {
    const option = dom.createElement('option');
    dom.setValue(option, opt);
    dom.setTextContent(option, opt);
    dom.appendChild(selectEl, option);
  });

  dom.setValue(selectEl, currentType ?? 'string');

  dom.addEventListener(selectEl, 'change', onChange);
  const removeChangeListener = createRemoveListener({
    dom,
    el: selectEl,
    event: 'change',
    handler: onChange,
  });
  disposers.push(removeChangeListener);

  return wrapSelectControl({ dom, selectEl });
};

/**
 * Creates an add button click handler for key-value rows
 * @param {object} rowData - The rows object containing key-value pairs.
 * @param {ToyCallback} render - ToyCallback to re-render the key-value editor
 * @returns {ToyCallback} The click event handler function
 */
export const createOnAddHandler = (rowData, render) => {
  return () => {
    // Add a new empty key only if there isn't already one
    if (!Object.hasOwn(rowData.rows, '')) {
      rowData.rows[''] = '';
      rowData.rowTypes[''] = 'string';
      render();
    }
  };
};

/**
 * Creates an event handler for removing a key-value row
 * @param {object} rowData - Row data object containing rows and rowTypes.
 * @param {object} rowData.rows - The rows object containing key-value pairs
 * @param {object} rowData.rowTypes - Per-key type map; entry for key is deleted on remove.
 * @param {ToyCallback} render - The render function to update the UI
 * @param {string} key - The key to remove
 * @returns {ToyCallback} The event handler function
 */
export const createOnRemove = (rowData, render, key) => e => {
  e.preventDefault();
  delete rowData.rows[key];
  delete rowData.rowTypes[key];
  render();
};

/**
 * Sets up an add button with a click handler that adds a new row.
 * @param {object} options - Configuration.
 * @param {object} options.dom - DOM utilities.
 * @param {HTMLElement} options.button - Button to set up.
 * @param {ToyCallback} options.onAdd - Click handler for adding a row.
 * @param {Array<ToyCallback>} options.disposers - Collects cleanup callbacks.
 * @returns {void}
 */
export const setupAddButton = ({ dom, button, onAdd, disposers }) => {
  dom.setTextContent(button, '+');
  dom.addEventListener(button, 'click', onAdd);
  const removeAddListener = createRemoveListener({
    dom,
    el: button,
    event: 'click',
    handler: onAdd,
  });
  disposers.push(removeAddListener);
};

/**
 * Sets up a remove button with a click handler that removes the corresponding row.
 * @param {object} options - Configuration.
 * @param {object} options.dom - DOM utilities.
 * @param {HTMLElement} options.button - Button to set up.
 * @param {ToyCallback} options.onRemove - Click handler for removing a row.
 * @param {Array<ToyCallback>} options.disposers - Collects cleanup callbacks.
 * @returns {void}
 */
export const setupRemoveButton = ({ dom, button, onRemove, disposers }) => {
  dom.setTextContent(button, '×');
  dom.addEventListener(button, 'click', onRemove);
  const removeRemoveListener = createRemoveListener({
    dom,
    el: button,
    event: 'click',
    handler: onRemove,
  });
  disposers.push(removeRemoveListener);
};

/**
 * Creates a staged factory for appending key-value rows.
 * @param {object} dom - DOM utilities.
 * @param {HTMLInputElement} textInput - Hidden JSON input.
 * @param {object} rowData - Row data object containing rows and rowTypes.
 * @param {ToyCallback} syncHiddenField - Updates the hidden field.
 * @returns {(entries: Array, disposers: Array<ToyCallback>, render: ToyCallback, container: HTMLElement) => (entry: [string, string], idx: number) => void} Row configuration stage.
 */
export const createKeyValueRow =
  (dom, textInput, rowData, syncHiddenField) =>
  (entries, disposers, render, container) =>
  ([key, value], idx) => {
    const rowEl = dom.createElement('div');
    dom.setClassName(rowEl, 'kv-row');

    // Create key and value elements
    const keyEl = createKeyElement({
      dom,
      key,
      onKey: createKeyInputHandler({
        dom,
        textInput,
        rowData,
        syncHiddenField,
      }),
      disposers,
    });
    const valueEl = createValueElement({
      dom,
      value,
      onValue: createValueInputHandler({
        dom,
        textInput,
        rowData,
        syncHiddenField,
      }),
      disposers,
    });
    dom.setDataAttribute(valueEl, 'prevKey', key);

    // Create type selector and toggle button (hidden by default)
    const effectiveRowData = rowData ?? { rows: {}, rowTypes: {} };
    const typeEl = createTypeElement({
      dom,
      currentType: effectiveRowData.rowTypes[key],
      onChange: event => {
        const currentKey = dom.getDataAttribute(keyEl, 'prevKey') ?? key;
        effectiveRowData.rowTypes[currentKey] = String(
          dom.getValue(dom.getCurrentTarget(event))
        );
        syncHiddenField(textInput, effectiveRowData, dom);
      },
      disposers,
    });
    const toggleBtn = createTypeToggleButton({
      dom,
      typeSelectEl: typeEl,
      disposers,
    });

    // Create and set up the appropriate button type
    const isAddButton = idx === entries.length - 1;
    const btnEl = createButton({
      dom,
      isAddButton,
      onClick: isAddButton
        ? createOnAddHandler(effectiveRowData, render)
        : createOnRemove(effectiveRowData, render, key),
      disposers,
    });

    dom.appendChild(rowEl, keyEl);
    dom.appendChild(rowEl, valueEl);
    dom.appendChild(rowEl, toggleBtn);
    dom.appendChild(rowEl, typeEl);
    dom.appendChild(rowEl, btnEl);
    dom.appendChild(container, rowEl);
  };

const createButton = ({ dom, isAddButton, onClick, disposers }) => {
  // Stryker disable next-line StringLiteral -- the DOM element tag is a fixed API contract.
  const button = dom.createElement('button');
  // Stryker disable next-line StringLiteral -- the button input type is a fixed API contract.
  dom.setType(button, 'button');

  if (isAddButton) {
    setupAddButton({
      dom,
      button,
      onAdd: onClick,
      disposers,
    });
  } else {
    setupRemoveButton({
      dom,
      button,
      onRemove: onClick,
      disposers,
    });
  }

  return button;
};

const parsedRequestPredicates = [isObject, hasRequestField, hasStringUrl];

/**
 * Determines if a parsed request object has the expected shape.
 * @param {object} parsed - Parsed JSON result.
 * @returns {boolean} True when the object contains a request with a URL.
 */
export function isValidParsedRequest(parsed) {
  return parsedRequestPredicates.every(fn => fn(parsed));
}

/**
 * Handles a parsed request object if it is valid.
 * @param {object} parsed - Parsed JSON result.
 * @param {object} env - Environment with fetchFn and dom helpers.
 * @param {{parent: HTMLElement, presenterKey: string}} options - Display options.
 * @returns {boolean} True if the parsed object was valid.
 */
export function handleParsedResult(parsed, env, options) {
  const isValid = isValidParsedRequest(parsed);
  if (isValid) {
    handleRequestResponse(parsed.request.url, env, options);
  }
  return isValid;
}

/**
 * Parses the JSON result and returns the parsed object or null if parsing fails.
 * @param {string} result - The JSON string to parse.
 * @returns {object|null} The parsed object or null.
 */
export function parseJSONResult(result) {
  try {
    return JSON.parse(result);
  } catch {
    return null;
  }
}

/**
 * Creates a submit handler function for an interactive toy.
 * @param {HTMLInputElement} inputElement - The input field.
 * @param {HTMLElement} outputParent - The parent element of the output element.
 * @param {object} globalState - The shared application state.
 * @param {ToyCallback} processingFunction - The toy's core logic function.
 * @param {ToyCallback} stopDefault - ToyCallback to prevent default event action.
 * @param {ToyCallback} createEnv - ToyCallback to create the environment map for the toy.
 * @param {ToyCallback} error - ToyCallback for logging errors.
 * @param {ToyCallback} addWarningFn - ToyCallback to add a warning style to the output.
 * @param {ToyCallback} fetchFn - ToyCallback to fetch data from a URL.
 * @param {ToyCallback} createElement - ToyCallback to create an element.
 * @param {ToyCallback} setTextContent - ToyCallback to set the text content of an element.
 * @returns {ToyCallback} An event handler function.
 */

import { createSectionUpdater } from '../../logic/boundary/browser/section-input.js';
const setOutput = createSectionUpdater('output', safeJsonParse, deepClone);

// New wrapper function
/**
 * Creates an error handler for input processing failures.
 * @param {object} env - Environment containing dom and errorFn.
 * @param {HTMLElement} parent - Element to display the error in.
 * @returns {ToyCallback} Error handler callback.
 */
function createHandleInputError(env, parent) {
  const logError = env.errorFn;
  const dom = env.dom;
  const addWarning = dom.addWarning;
  return e => {
    logError('Error processing input:', e);
    setTextContent(
      { content: `Error: ${e.message}`, presenterKey: 'text' },
      dom,
      parent
    );
    addWarning(parent);
  };
}

/**
 * Creates an input processor bound to its processing environment.
 * @param {HTMLInputElement} inputElement - The live input field.
 * @param {ToyCallback} processingFunction - ToyCallback to process the input.
 * @param {object} env - Environment providing DOM helpers and state.
 * @returns {ToyCallback} Output update function.
 */
export const createProcessInputAndSetOutput =
  (inputElement, processingFunction, env) =>
  (parent, outputSelect, article) => {
    const toyEnv = env.createEnv();
    const result = processingFunction(getInputValue(inputElement), toyEnv);
    // Assume article and article.id are always truthy, no need to log
    setOutput(JSON.stringify({ [article.id]: result }), toyEnv);
    const parsed = parseJSONResult(result);
    const presenterKey = outputSelect.value;
    if (!handleParsedResult(parsed, env, { parent, presenterKey })) {
      setTextContent({ content: result, presenterKey }, env.dom, parent);
    }
  };

/**
 * Wraps processing with error handling.
 * @param {object} elements - DOM elements used by the toy.
 * @param {ToyCallback} processingFunction - ToyCallback to process the input.
 * @param {object} env - Environment providing DOM helpers and state.
 * @returns {void}
 */
function handleInputProcessing(elements, processingFunction, env) {
  const handleInputError = createHandleInputError(
    env,
    elements.outputParentElement
  );
  try {
    createProcessInputAndSetOutput(
      elements.inputElement,
      processingFunction,
      env
    )(elements.outputParentElement, elements.outputSelect, elements.article);
  } catch (e) {
    handleInputError(e);
  }
}

export const createHandleSubmit =
  (elements, processingFunction, env) => event => {
    const { dom } = env;
    dom.stopDefault(event);
    handleInputProcessing(elements, processingFunction, env);
  };

/**
 * Reads the live input value from the DOM helper or element fallback.
 * @param {object} dom - DOM helper object.
 * @param {HTMLInputElement} inputElement - The live input element.
 * @returns {string} Current live value.
 */
function readLiveInputValue(dom, inputElement) {
  return String(getDomValue(dom, inputElement) ?? inputElement.value ?? '');
}

/**
 * Requests the next auto-submit frame using the available DOM scheduler.
 * @param {object} dom - DOM helper object.
 * @param {ToyCallback} callback - Frame callback.
 * @returns {number} Frame identifier.
 */
function requestAutoSubmitFrame(dom, callback) {
  if (typeof dom.requestAnimationFrame === 'function') {
    return dom.requestAnimationFrame(callback);
  }
  if (typeof dom.setTimeout !== 'function') {
    throw new Error('dom.setTimeout is not a function');
  }
  return dom.setTimeout(() => callback(Date.now()), 16);
}

/**
 * Cancels a previously requested auto-submit frame.
 * @param {object} dom - DOM helper object.
 * @param {number|null} frameId - Frame identifier.
 * @returns {void}
 */
function cancelAutoSubmitFrame(dom, frameId) {
  if (frameId === null) {
    return;
  }
  if (typeof dom.cancelAnimationFrame === 'function') {
    dom.cancelAnimationFrame(frameId);
    return;
  }
  if (typeof dom.clearTimeout !== 'function') {
    throw new Error('dom.clearTimeout is not a function');
  }
  dom.clearTimeout(frameId);
}

/**
 * Creates a polling registration operation for an interactive component.
 * @param {object} elements - Interactive component elements.
 * @param {ToyCallback} processingFunction - Component processor.
 * @param {object} env - Environment helpers.
 * @returns {ToyCallback} Registration function accepting polling state.
 */
const createRegisterAutoSubmitPolling =
  (elements, processingFunction, env) => autoSubmitState => {
    const { dom } = env;
    if (autoSubmitState.frameId !== null) {
      return;
    }
    const poll = () => {
      const nextValue = readLiveInputValue(dom, elements.inputElement);
      autoSubmitState.lastValue = nextValue;
      setInputValue(elements.inputElement, nextValue);
      handleInputProcessing(elements, processingFunction, env);
      autoSubmitState.frameId = requestAutoSubmitFrame(dom, poll);
    };
    autoSubmitState.lastValue = readLiveInputValue(dom, elements.inputElement);
    autoSubmitState.frameId = requestAutoSubmitFrame(dom, poll);
  };

/**
 * Unregisters the polling loop for auto-submit.
 * @param {object} dom - DOM helper object.
 * @param {{frameId: number|null, lastValue: string|null}} autoSubmitState - Polling state.
 * @returns {void}
 */
function unregisterAutoSubmitPolling(dom, autoSubmitState) {
  cancelAutoSubmitFrame(dom, autoSubmitState.frameId);
  autoSubmitState.frameId = null;
  autoSubmitState.lastValue = null;
}

/**
 * Create an auto-submit checkbox handler.
 * @param {{ autoSubmitCheckbox: HTMLElement|null, register: (...args: unknown[]) => unknown, unregister: (...args: unknown[]) => unknown }} options Handler options.
 * @returns {() => void} Checkbox handler.
 */
export function createAutoSubmitCheckboxHandler({
  autoSubmitCheckbox,
  register,
  unregister,
}) {
  return () => {
    if (!autoSubmitCheckbox) {
      return;
    }
    if (autoSubmitCheckbox.checked) {
      register();
      return;
    }
    unregister();
  };
}

/**
 * Disable the input field and submit button for an interactive component.
 * @param {HTMLInputElement} inputElement - Input field to disable.
 * @param {HTMLButtonElement} submitButton - Submit button to disable.
 * @returns {void}
 */
function disableInputAndButton(inputElement, submitButton) {
  inputElement.disabled = true;
  submitButton.disabled = true;
}

/**
 * Checks for any falsy elements in the list.
 * @param {Array<HTMLElement>} elements - Elements to verify.
 * @returns {boolean} True if any element is missing.
 */
function hasMissingElement(elements) {
  return elements.some(el => !el);
}

/**
 * Retrieves the input and submit elements for a toy article.
 * @param {object} dom - DOM helper object.
 * @param {HTMLElement} article - Article containing the toy.
 * @param {ToyCallback} logWarning - Logger for missing elements.
 * @returns {{inputElement: HTMLInputElement, submitButton: HTMLButtonElement}|null}
 *   Object with elements or null if missing.
 */
function getInteractiveElements(dom, article, logWarning) {
  const inputElement = dom.querySelector(article, 'input[type="text"]');
  const submitButton = dom.querySelector(article, 'button[type="submit"]');
  if (hasMissingElement([inputElement, submitButton])) {
    logWarning(
      'Interactive component missing input or button in article',
      article.id
    );
    return null;
  }
  return { inputElement, submitButton };
}

/**
 * Creates the first stage of an interactive component initializer.
 * @param {object} globalState - Shared application state.
 * @param {Function} createEnvFn - Creates the component processing environment.
 * @param {Function} errorFn - Reports component processing errors.
 * @param {Function} fetchFn - Fetches component request URLs.
 * @returns {Function} Initializer stage accepting runtime services.
 */
const createInteractiveComponentInitializer =
  (globalState, createEnvFn, errorFn, fetchFn) =>
  (bindEffectBoundary, dom, getUuid, loggers) => {
    const logInfo = loggers.logInfo;
    const logWarning = loggers.logWarning;
    return (article, processingFunction) => {
      logInfo('Initializing interactive component for article', article.id);
      const elements = getInteractiveElements(dom, article, logWarning);
      if (!elements) {
        return;
      }
      const { inputElement, submitButton } = elements;
      const initialValue = inputElement.value;
      setInputValue(inputElement, initialValue);
      const handleInputUpdate = () => {
        const nextValue = dom.getValue?.(inputElement) ?? inputElement.value;
        setInputValue(inputElement, nextValue);
      };
      dom.addEventListener(inputElement, 'input', handleInputUpdate);
      // Temporary debug logging for issue investigation
      logInfo('Found button element:', submitButton);
      const outputParent = dom.querySelector(article, 'div.output'); // Get the parent element
      const outputSelect = dom.querySelector(article, 'select.output');

      // Disable input and submit during initialization
      disableInputAndButton(inputElement, submitButton);

      const presenterKey = 'text';
      // Update message to show JS is running, replacing <p.output> with paragraph
      const initialisingWarning = setTextContent(
        { content: 'Initialising...', presenterKey },
        dom,
        outputParent
      );

      // Use logInfo directly from config
      const env = {
        globalState,
        createEnv: createEnvFn,
        errorFn,
        fetchFn,
        bindEffectBoundary,
        dom,
        logInfo,
        getUuid,
      };
      const handleSubmit = createHandleSubmit(
        {
          inputElement,
          outputElement: initialisingWarning,
          outputParent,
          outputParentElement: outputParent,
          outputSelect,
          article,
        },
        processingFunction,
        env
      );

      const autoSubmitCheckbox = dom.querySelector(
        article,
        AUTO_SUBMIT_CHECKBOX_SELECTOR
      );
      const autoSubmitState = { frameId: null, lastValue: null };
      const handleAutoCheckboxChange = createAutoSubmitCheckboxHandler({
        autoSubmitCheckbox,
        register: () => {
          createRegisterAutoSubmitPolling(
            {
              inputElement,
              outputElement: initialisingWarning,
              outputParent,
              outputParentElement: outputParent,
              outputSelect,
              article,
            },
            processingFunction,
            env
          )(autoSubmitState);
        },
        unregister: () => unregisterAutoSubmitPolling(env.dom, autoSubmitState),
      });
      if (autoSubmitCheckbox) {
        dom.addEventListener(
          autoSubmitCheckbox,
          'change',
          handleAutoCheckboxChange
        );
        autoSubmitCheckbox.checked = false;
      }

      // Add event listener to the submit button
      dom.addEventListener(submitButton, 'click', handleSubmit);

      // Add event listener for Enter key in the input field
      dom.addEventListener(
        inputElement,
        'keypress',
        createHandleKeyPress(handleSubmit)
      );

      // Enable controls when initialization is complete using the function from this module
      enableInteractiveControls(
        { inputElement, submitButton, parent: outputParent },
        dom,
        presenterKey
      );

      if (autoSubmitCheckbox) {
        dom.enable(autoSubmitCheckbox);
      }
    };
  };

/**
 * Initializes the interactive elements within a toy article.
 * @param {HTMLElement} article - The article containing the toy.
 * @param {ToyCallback} processingFunction - The toy's core logic function.
 * @param {{globalState: object, createEnvFn: Function, errorFn: Function, fetchFn: (permission: import('../../../types/allow-effects').AllowEffects, url: string) => Promise<Response>, bindEffectBoundary: import('../../../types/allow-effects').AllowEffectsBoundary, dom: object, getUuid: Function, loggers: object}} config - Browser dependencies.
 * @returns {void} Nothing.
 */
export function initializeInteractiveComponent(
  article,
  processingFunction,
  config
) {
  return createInteractiveComponentInitializer(
    config.globalState,
    config.createEnvFn,
    config.errorFn,
    config.fetchFn
  )(
    config.bindEffectBoundary,
    config.dom,
    config.getUuid,
    config.loggers
  )(article, processingFunction);
}

/**
 * Returns a keypress event handler that triggers submit on Enter key.
 * @param {ToyCallback} handleSubmit - The submit handler function to call on Enter key.
 * @returns {ToyCallback} Keypress event handler.
 */
function createHandleKeyPress(handleSubmit) {
  return event => {
    if (event.key === 'Enter') {
      handleSubmit(event);
    }
  };
}

/**
 * Creates a visible component initializer bound to its environment.
 * @param {object} env - Interactive component access and logging services.
 * @returns {Function} Initializer stage accepting an observer creator.
 */
const createVisibleComponentsInitializer =
  env => createIntersectionObserver => {
    const { win, logInfo, logWarning, getElement } = env;
    if (env.hasNoInteractiveComponents(win)) {
      logWarning('No interactive components found to initialize');
      return;
    }
    const interactiveComponents = env.getInteractiveComponents(win);
    const interactiveComponentCount = env.getInteractiveComponentCount(win);
    logInfo(
      'Initializing',
      interactiveComponentCount,
      'interactive components via IntersectionObserver'
    );
    const init = env.getComponentInitializer(
      getElement,
      logWarning,
      createIntersectionObserver
    );
    interactiveComponents.forEach(init);
  };

/**
 * Finds registered interactive components and initializes them when visible.
 * @param {object} env - Services for finding and initializing components.
 * @param {ToyCallback} createIntersectionObserver - Creates observers for components.
 * @returns {void} Nothing.
 */
export function initializeVisibleComponents(env, createIntersectionObserver) {
  createVisibleComponentsInitializer(env)(createIntersectionObserver);
}

/**
 * Remove entries where both key and value are empty strings.
 * @param {object} rows - Key-value pairs to filter.
 * @returns {object} Object containing only non-empty entries.
 */
const filterNonEmptyEntries = rows =>
  Object.fromEntries(Object.entries(rows).filter(([k, v]) => k || v));

/**
 * Coerce a string value to the specified type for JSON serialisation.
 * @param {string} value - Raw string value from the input field.
 * @param {string} type - Target type: 'string', 'number', 'boolean', or 'json'.
 * @returns {unknown} Coerced value; invalid number yields null, invalid json yields null.
 */
export const coerceValue = (value, type) => {
  if (type === 'number') {
    const n = parseFloat(value);
    if (Number.isNaN(n)) {
      return null;
    }
    return n;
  }

  if (type === 'boolean') {
    return value.toLowerCase() === 'true';
  }

  if (type === 'json') {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }

  return value;
};

/**
 * Synchronize the hidden field with the filtered rows.
 * @param {HTMLInputElement} textInput - Hidden input element to update.
 * @param {object} rowData - Key-value pairs and per-key type map to serialise.
 * @param {object} dom - DOM helper utilities.
 * @returns {void}
 */
export const syncHiddenField = (textInput, rowData, dom) => {
  const filtered = filterNonEmptyEntries(rowData.rows);
  const coerced = Object.fromEntries(
    Object.entries(filtered).map(([k, v]) => [
      k,
      coerceValue(v, rowData.rowTypes[k]),
    ])
  );
  const serialised = JSON.stringify(coerced);
  dom.setValue(textInput, serialised);
  setInputValue(textInput, serialised);
};

/**
 * Ensures a dynamic key/value editor exists just after the given hidden text input.
 * @param {HTMLElement} container - The container element to render the editor into
 * @param {HTMLInputElement} textInput - The hidden input element that stores the JSON string
 * @param {object} dom - The DOM utilities object
 * @returns {HTMLElement} The container element for the key-value editor
 */
/**
 * Creates a render function with access to the given disposers array and rows
 * @param {ToyCallback} syncHiddenField - Callback to sync the hidden field.
 * @param {HTMLInputElement} textInput - Hidden input element.
 * @param {object} rowData - Row data to serialize.
 * @param {object} dom - DOM utilities object.
 * @returns {ToyCallback} The render function
 */
export const syncRowData = (syncHiddenField, textInput, rowData, dom) =>
  syncHiddenField(textInput, rowData ?? { rows: {}, rowTypes: {} }, dom);

export const createRenderer =
  (dom, disposersArray, container) => (rowData, textInput, syncHiddenField) => {
    const effectiveRowData = rowData ?? { rows: {}, rowTypes: {} };
    const syncWithRowData = (ti, rd, d) =>
      syncRowData(syncHiddenField, ti, rd, d);
    /**
     * Renders the key-value input UI
     */
    const render = () => {
      clearDisposers(disposersArray);
      dom.removeAllChildren(container);

      // If no keys, add a single empty row
      if (Object.keys(effectiveRowData.rows).length === 0) {
        effectiveRowData.rows[''] = '';
      }

      const entries = Object.entries(effectiveRowData.rows);
      entries.forEach(
        createKeyValueRow(dom, textInput, effectiveRowData, syncWithRowData)(
          entries,
          disposersArray,
          render,
          container
        )
      );

      syncWithRowData(textInput, effectiveRowData, dom);
    };

    return render;
  };

/**
 * New version: accepts a config object and delegates to the original.
 * @param {object} config - An object containing win, doc, logFn, warnFn, getElementByIdFn, and createIntersectionObserverFn.
 */

/**
 * Creates a function that initializes dropdown event listeners
 * @param {ToyCallback} onOutputChange - Handler for output dropdown changes
 * @param {ToyCallback} onInputChange - Handler for input dropdown changes
 * @param {object} dom - The DOM utilities object
 * @returns {ToyCallback} A function that initializes dropdown event listeners
 */
export const createDropdownInitializer = (
  onOutputChange,
  onInputChange,
  dom
) => {
  return () => {
    const outputDropdowns = Array.from(
      dom.querySelectorAll('article.entry .value select.output')
    );
    outputDropdowns.forEach(dropdown => {
      onOutputChange({ currentTarget: dropdown });
      createAddDropdownListener(onOutputChange, dom)(dropdown);
    });

    // Add event listeners to toy input dropdowns
    const inputDropdowns = Array.from(
      dom.querySelectorAll('article.entry .value select.input')
    );
    inputDropdowns.forEach(dropdown => {
      onInputChange({ currentTarget: dropdown });
      createAddDropdownListener(onInputChange, dom)(dropdown);
    });
  };
};

/**
 * Create a deep cloned copy of the provided global state.
 * @param {object} globalState - State object to clone.
 * @returns {object} A deep copy of `globalState`.
 */
export const getDeepStateCopy = globalState => deepClone(globalState);

/**
 * Create the browser toys wrapper handle.
 * @returns {Record<string, ToyCallback>} Toy orchestration exports.
 */
export function createToysHandle() {
  return {
    convertArrayToKeyValueObject,
    parseExistingRows,
    clearDisposers,
    createDispose,
    createAddDropdownListener,
    ensureKeyValueInput,
    handleKVType,
    kvHandler,
    createInputDropdownHandler,
    getComponentInitializer,
    handleDropdownChange,
    toggleToyFocusMode,
    createOutputDropdownHandler,
    handleModuleError,
    getModuleInitializer,
    makeModuleConfig,
    makeObserverCallback,
    makeCreateIntersectionObserver,
    enableInteractiveControls,
    getText,
    makeDisplayBody,
    getFetchErrorHandler,
    handleRequestResponse,
    createKeyInputHandler,
    createValueInputHandler,
    createKeyElement,
    createValueElement,
    createTypeToggleButton,
    createTypeElement,
    createOnAddHandler,
    createOnRemove,
    setupAddButton,
    setupRemoveButton,
    createKeyValueRow,
    isValidParsedRequest,
    handleParsedResult,
    parseJSONResult,
    createProcessInputAndSetOutput,
    createHandleSubmit,
    initializeInteractiveComponent,
    initializeVisibleComponents,
    coerceValue,
    syncHiddenField,
    createRenderer,
    syncRowData,
    createDropdownInitializer,
    readLiveInputValue,
    requestAutoSubmitFrame,
    cancelAutoSubmitFrame,
    createRegisterAutoSubmitPolling,
    unregisterAutoSubmitPolling,
    getInteractiveElements,
    getDeepStateCopy,
  };
}
