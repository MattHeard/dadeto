import * as browserCore from '../browser-core.js';
import {
  createInputDisposer,
  revealAndEnable,
  writeMirroredInputValue,
} from './browserInputHandlersCore.js';
import { ensureConfiguredSpecialInput } from './sharedSpecialInput.js';
import { FILE_INPUT_SETTINGS } from '../../../logic/core/browser/inputHandlers/fileInputSettings.js';

/** @typedef {import('../domHelpers.js').DOMHelpers} DOMHelpers */

const FILE_INPUT_SELECTOR = String.fromCharCode(
  105,
  110,
  112,
  117,
  116,
  91,
  116,
  121,
  112,
  101,
  61,
  34,
  102,
  105,
  108,
  101,
  34,
  93
);

/**
 * Create a file input element for uploading CSV text.
 * @param {DOMHelpers} dom DOM helper utilities.
 * @returns {HTMLInputElement} File input element.
 */
function createFileInputElement(dom) {
  const fileInput = /** @type {HTMLInputElement} */ (
    dom.createElement('input')
  );
  dom.setType(fileInput, FILE_INPUT_SETTINGS.type);
  dom.setClassName(fileInput, FILE_INPUT_SETTINGS.className);
  fileInput.accept = FILE_INPUT_SETTINGS.accept;
  return fileInput;
}

/**
 * Sync the hidden text input with uploaded file contents.
 * @param {HTMLInputElement} textInput Hidden input field.
 * @param {DOMHelpers} dom DOM helper utilities.
 * @param {string} content Uploaded file text.
 * @returns {void}
 */
function syncTextInput(textInput, dom, content) {
  writeMirroredInputValue(textInput, dom, content);
}

/**
 * Read the text contents of the first selected file.
 * @param {HTMLInputElement} fileInput File upload control.
 * @returns {Promise<string | null>} Uploaded contents or null when no file is selected.
 */
function readSelectedFileText(fileInput) {
  const selectedFile = fileInput.files && fileInput.files[0];
  if (selectedFile) {
    return selectedFile.text();
  }

  return Promise.resolve(null);
}

/**
 * Sync uploaded content when a file is selected.
 * @param {HTMLInputElement} textInput Hidden input field.
 * @param {DOMHelpers} dom DOM helper utilities.
 * @param {string | null} content Uploaded file text.
 * @returns {void}
 */
function syncSelectedFileText(textInput, dom, content) {
  if (content === null) {
    return;
  }

  syncTextInput(textInput, dom, content);
}

/**
 * Create a change handler that loads CSV file contents into the hidden text input.
 * @param {{ dom: DOMHelpers, textInput: HTMLInputElement }} options Wiring dependencies.
 * @returns {(event: Event) => Promise<void>} Change handler.
 */
function createFileChangeHandler({ dom, textInput }) {
  return event => {
    const fileInput = /** @type {HTMLInputElement} */ (
      dom.getCurrentTarget(event)
    );
    return readSelectedFileText(fileInput).then(content =>
      syncSelectedFileText(textInput, dom, content)
    );
  };
}

/**
 * Create and wire the file input for a hidden text field.
 * @param {DOMHelpers} dom DOM helper utilities.
 * @param {HTMLInputElement} textInput Hidden text input.
 * @returns {HTMLInputElement} Configured file input.
 */
function createBoundFileInput(dom, textInput) {
  const input = createFileInputElement(dom);
  const handleChange = createFileChangeHandler({ dom, textInput });
  dom.addEventListener(input, 'change', handleChange);
  /** @type {HTMLInputElement & { _dispose?: () => void }} */ (input)._dispose =
    createInputDisposer(dom, input, handleChange);
  return input;
}

/**
 * Ensure the file input exists and is wired to the hidden text input.
 * @param {HTMLElement} container Container element.
 * @param {HTMLInputElement} textInput Hidden text input.
 * @param {DOMHelpers} dom DOM helper utilities.
 * @returns {HTMLInputElement} File input element.
 */
export const ensureFileInput = (container, textInput, dom) => {
  return ensureConfiguredSpecialInput({
    selector: FILE_INPUT_SELECTOR,
    container,
    textInput,
    dom,
    createSpecialInput: () => createBoundFileInput(dom, textInput),
    configure:
      /**
       * Configure and activate the file input.
       * @param {HTMLInputElement} fileInput Input to update.
       * @returns {HTMLInputElement} Configured input.
       */
      fileInput => {
        dom.setClassName(fileInput, FILE_INPUT_SETTINGS.className);
        fileInput.accept = FILE_INPUT_SETTINGS.accept;
        revealAndEnable(fileInput, dom);
        return fileInput;
      },
  });
};

/**
 * Switch the UI to a file upload input for CSV imports.
 * @param {DOMHelpers} dom DOM helper utilities.
 * @param {HTMLElement} container Container holding the toy inputs.
 * @param {HTMLInputElement} textInput Hidden text input element.
 * @returns {void}
 */
export function fileHandler(dom, container, textInput) {
  browserCore.hideAndDisable(textInput, dom);
  browserCore.applyBaseCleanupHandlers({ container, dom });
  ensureFileInput(container, textInput, dom);
}
