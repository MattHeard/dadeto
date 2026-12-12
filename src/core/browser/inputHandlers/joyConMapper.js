import * as browserCore from '../browser-core.js';
import { createManagedFormShell } from './createDendriteHandler.js';

/** @typedef {import('../domHelpers.js').DOMHelpers} DOMHelpers */
/** @typedef {{ pressed: boolean, value: number }} ButtonSnapshot */
/** @typedef {{ buttons: ButtonSnapshot[], axes: number[] }} GamepadSnapshot */
/** @typedef {{ buttons: ButtonSnapshot[], axes: number[] }} HidSnapshot */
/** @typedef {{ device?: HidDeviceLike }} HidConnectEventLike */
/** @typedef {{ data: { buffer: ArrayBuffer }, reportId?: number }} HidInputReportEventLike */
/**
 * @typedef {{
 *   vendorId?: number,
 *   productId?: number,
 *   productName?: string,
 *   collections?: unknown[],
 *   opened?: boolean,
 *   open?: () => Promise<void>,
 *   addEventListener?: (type: 'inputreport', handler: (event: HidInputReportEventLike) => void) => void,
 *   removeEventListener?: (type: 'inputreport', handler: (event: HidInputReportEventLike) => void) => void,
  }} HidDeviceLike */
/**
 * @typedef {{
 *   requestDevice?: (options: { filters: Array<{ vendorId: number, productId?: number }> }) => Promise<HidDeviceLike[]>,
 *   getDevices?: () => Promise<HidDeviceLike[]>,
 *   addEventListener?: (type: 'connect' | 'disconnect', handler: (event: HidConnectEventLike) => void) => void,
 *   removeEventListener?: (type: 'connect' | 'disconnect', handler: (event: HidConnectEventLike) => void) => void,
  }} HidApiLike */
/** @typedef {{ navigator?: { hid?: HidApiLike } }} HidNavigatorLike */
/** @typedef {{ type: 'button', index: number, value: number }} ButtonCapture */
/** @typedef {{ type: 'axis', axis: number, direction: 'negative' | 'positive', magnitude: number }} AxisCapture */
/** @typedef {{ key: string, label: string, type: 'button' | 'axis', direction?: 'negative' | 'positive' }} MapperControl */
/** @typedef {{ mappings: Record<string, unknown>, skippedControls: string[] }} StoredMapperState */
/** @typedef {ButtonCapture | AxisCapture} CaptureResult */
/** @typedef {{ dom: DOMHelpers, textInput: HTMLInputElement, autoSubmitCheckbox: HTMLInputElement | null, started: boolean, currentIndex: number, currentControl: MapperControl | null, previousSnapshot: GamepadSnapshot | null, hidSnapshot: HidSnapshot | null, hidPendingSnapshot: HidSnapshot | null, hidPendingSnapshotCount: number, hidDevices: HidDeviceLike[], stored: StoredMapperState, list: HTMLElement, prompt: HTMLElement, subprompt: HTMLElement, dot: HTMLElement, statusText: HTMLElement, metaIndex: HTMLElement, metaId: HTMLElement, disposers: Array<() => void> }} MapperState */
/** @typedef {{ className?: string, text?: string }} ElementOptions */

const EMPTY_ELEMENT_OPTIONS = /** @type {ElementOptions} */ (
  Object.freeze({ className: '' })
);
const JOYCON_VENDOR_ID = 0x057e;
const JOYCON_PRODUCT_IDS = [0x2006, 0x2007, 0x2008, 0x2009];

const MAPPER_STORAGE_KEY = 'JOYMAP1';
const PERMANENT_DATA_KEY = 'permanentData';
const DENDRITE_FORM_CLASS = browserCore.DENDRITE_FORM_SELECTOR.slice(1);
const AUTO_SUBMIT_CHECKBOX_SELECTOR = '.auto-submit-checkbox';
const AXIS_THRESHOLD = 0.55;
const AXIS_DELTA_THRESHOLD = 0.18;
const BUTTON_THRESHOLD = 0.65;
const EMPTY_MAPPER_STATE = { mappings: {}, skippedControls: [] };
const NOOP_LOG = () => {};

const CONTROLS = /** @type {MapperControl[]} */ ([
  { key: 'l', label: 'L', type: 'button' },
  { key: 'zl', label: 'ZL', type: 'button' },
  { key: 'minus', label: 'Minus', type: 'button' },
  { key: 'capture', label: 'Capture', type: 'button' },
  { key: 'stick_press', label: 'Stick Press', type: 'button' },
  { key: 'dpad_up', label: 'D-Pad Up', type: 'button' },
  { key: 'dpad_down', label: 'D-Pad Down', type: 'button' },
  { key: 'dpad_left', label: 'D-Pad Left', type: 'button' },
  { key: 'dpad_right', label: 'D-Pad Right', type: 'button' },
  {
    key: 'stick_left',
    label: 'Stick Left',
    type: 'axis',
    direction: 'negative',
  },
  {
    key: 'stick_right',
    label: 'Stick Right',
    type: 'axis',
    direction: 'positive',
  },
  { key: 'stick_up', label: 'Stick Up', type: 'axis', direction: 'negative' },
  {
    key: 'stick_down',
    label: 'Stick Down',
    type: 'axis',
    direction: 'positive',
  },
]);

/**
 * Finds the article wrapper that owns the mapper UI.
 * @param {Element} container
 *   Mapper root container.
 * @returns {HTMLElement | null}
 *   Closest article entry, if present.
 */
function getClosestArticle(container) {
  return /** @type {HTMLElement | null} */ (container.closest('article.entry'));
}

/**
 * Reads the article-level auto-submit checkbox used by the toy shell.
 * @param {Element} container
 *   Mapper root container.
 * @param {DOMHelpers} dom
 *   DOM helper facade for queries and writes.
 * @returns {HTMLInputElement | null}
 *   Auto-submit checkbox for the current article.
 */
function getAutoSubmitCheckbox(container, dom) {
  const article = getClosestArticle(container);
  if (!article) {
    return null;
  }

  return /** @type {HTMLInputElement | null} */ (
    dom.querySelector(article, AUTO_SUBMIT_CHECKBOX_SELECTOR)
  );
}

/**
 * @param {HTMLInputElement} checkbox
 *   Checkbox to notify after the checked state changes.
 * @returns {void}
 */
function dispatchChangeEvent(checkbox) {
  checkbox.dispatchEvent(new Event('change'));
}

/**
 * @param {HTMLInputElement | null} autoSubmitCheckbox
 *   Optional auto-submit checkbox associated with the mapper toy.
 * @returns {void}
 */
function enableAutoSubmit(autoSubmitCheckbox) {
  if (!autoSubmitCheckbox) {
    return;
  }

  autoSubmitCheckbox.checked = true;
  dispatchChangeEvent(autoSubmitCheckbox);
}

/**
 * @param {{ dom: DOMHelpers, textInput: HTMLInputElement, autoSubmitCheckbox: HTMLInputElement | null, payload: Record<string, unknown> }} input
 *   Dependencies and payload required to sync the hidden toy input field.
 * @returns {void}
 */
function syncToyInput({ dom, textInput, autoSubmitCheckbox, payload }) {
  const serialised = JSON.stringify(payload);
  dom.setValue(textInput, serialised);
  browserCore.setInputValue(textInput, serialised);
  enableAutoSubmit(autoSubmitCheckbox);
}

/**
 * @param {DOMHelpers} dom
 *   DOM helper facade that exposes the browser gamepad reader.
 * @returns {Gamepad | null}
 *   First connected gamepad exposed by the browser, if any.
 */
function currentPad(dom) {
  return readConnectedGamepads(dom)[0] ?? null;
}

/**
 * Return the most recent WebHID snapshot, if one has been observed.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {HidSnapshot | null}
 *   Latest HID snapshot or null when none has been received.
 */
function currentHidSnapshot(state) {
  return state.hidSnapshot;
}

/**
 * Return the first available controller snapshot from either gamepad or HID sources.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {GamepadSnapshot | HidSnapshot | null}
 *   Normalized controller snapshot or null when no input source is available.
 */
function currentControllerSnapshot(state) {
  return currentHidSnapshot(state) ?? snapshotGamepad(currentPad(state.dom));
}

/**
 * Determine whether any controller source is currently connected.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {boolean}
 *   True when either a gamepad or HID device is connected.
 */
function hasConnectedController(state) {
  return Boolean(currentPad(state.dom) || (state.hidDevices?.length ?? 0) > 0);
}

/**
 * Begin listening for WebHID input reports when the browser exposes them.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {Array<() => void>} disposers
 *   Cleanup callbacks for the mapper lifecycle.
 * @returns {void}
 *   Registers listeners when WebHID is available.
 */
function initializeWebHidCapture(state, disposers) {
  const navigator = /** @type {{ hid?: HidApiLike } | undefined} */ (
    state.dom.globalThis?.navigator
  );
  const hid = navigator?.hid;
  if (!hid || typeof hid.getDevices !== 'function') {
    return;
  }

  if (typeof hid.addEventListener === 'function') {
    const connectHandler = /** @type {(event: HidConnectEventLike) => void} */ (
      event => {
        if (event.device) {
          state.hidDevices.push(event.device);
        }
        logHidDeviceEvent(
          'connected',
          event.device,
          state.dom?.log ?? NOOP_LOG
        );
        renderPrompt(state);
        renderMeta(state);
      }
    );
    const disconnectHandler =
      /** @type {(event: HidConnectEventLike) => void} */ (
        event => {
          if (event.device) {
            state.hidDevices = state.hidDevices.filter(
              device => device !== event.device
            );
          }
          logHidDeviceEvent(
            'disconnected',
            event.device,
            state.dom?.log ?? NOOP_LOG
          );
          renderPrompt(state);
          renderMeta(state);
        }
      );
    hid.addEventListener('connect', connectHandler);
    hid.addEventListener('disconnect', disconnectHandler);
    disposers.push(() => hid.removeEventListener?.('connect', connectHandler));
    disposers.push(() =>
      hid.removeEventListener?.('disconnect', disconnectHandler)
    );
  }

  void hid.getDevices().then(
    /**
     * @param {HidDeviceLike[]} devices
     *   Devices currently exposed by the browser.
     */
    devices => {
      state.hidDevices = devices;
      devices.forEach(device =>
        logHidDeviceEvent('available', device, state.dom?.log ?? NOOP_LOG)
      );
      devices.forEach(device =>
        attachHidDeviceListener(state, disposers, device)
      );
    }
  );
}

/**
 * Prompt for Joy-Con devices and open any returned HID handles.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {Array<() => void>} disposers
 *   Cleanup callbacks for the mapper lifecycle.
 * @returns {Promise<void>}
 *   Resolves after any returned devices are opened and wired for reports.
 */
async function requestAndOpenJoyConDevices(state, disposers) {
  const navigator = /** @type {{ hid?: HidApiLike } | undefined} */ (
    state.dom.globalThis?.navigator
  );
  const hid = navigator?.hid;
  if (!hid || typeof hid.requestDevice !== 'function') {
    return;
  }

  const devices = await hid.requestDevice({
    filters: JOYCON_PRODUCT_IDS.map(productId => ({
      vendorId: JOYCON_VENDOR_ID,
      productId,
    })),
  });

  for (const device of devices) {
    await openGrantedJoyConDevice(state, disposers, device);
  }

  renderPrompt(state);
  renderMeta(state);
}

/**
 * Open and wire a single granted Joy-Con device.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {Array<() => void>} disposers
 *   Cleanup callbacks for the mapper lifecycle.
 * @param {HidDeviceLike | null | undefined} device
 *   Granted HID device.
 * @returns {Promise<void>}
 *   Resolves after the device has been opened and tracked.
 */
async function openGrantedJoyConDevice(state, disposers, device) {
  if (!device) {
    return;
  }

  if (typeof device.open === 'function' && !device.opened) {
    await device.open();
  }

  if (!state.hidDevices.includes(device)) {
    state.hidDevices.push(device);
  }

  logHidDeviceEvent('connected', device, state.dom?.log ?? NOOP_LOG);
  attachHidDeviceListener(state, disposers, device);
}

/**
 * Attach an inputreport listener to a granted HID device.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {Array<() => void>} disposers
 *   Cleanup callbacks for the mapper lifecycle.
 * @param {HidDeviceLike} device
 *   Granted HID device.
 * @returns {void}
 *   Updates the mapper snapshot whenever the device emits a report.
 */
function attachHidDeviceListener(state, disposers, device) {
  if (typeof device.addEventListener !== 'function') {
    return;
  }

  const handler = /** @type {(event: HidInputReportEventLike) => void} */ (
    event => {
      logHidReportEvent(device, event, state.dom?.log ?? NOOP_LOG);
      updateHidSnapshot(state, snapshotHidInputReport(event));
    }
  );
  device.addEventListener('inputreport', handler);
  disposers.push(() => {
    if (typeof device.removeEventListener === 'function') {
      device.removeEventListener('inputreport', handler);
    }
  });
}

/**
 * Stabilize noisy HID snapshots before feeding them into capture detection.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {HidSnapshot} snapshot
 *   Fresh normalized HID snapshot.
 * @returns {void}
 *   Stores the snapshot only after it repeats.
 */
function updateHidSnapshot(state, snapshot) {
  const previous = state.hidPendingSnapshot;
  let sameAsPending = false;
  if (previous) {
    sameAsPending = sameHidSnapshot(previous, snapshot);
  }

  if (!sameAsPending) {
    state.hidPendingSnapshot = snapshot;
    state.hidPendingSnapshotCount = 1;
    return;
  }

  state.hidPendingSnapshotCount += 1;
  if (state.hidPendingSnapshotCount < 2) {
    return;
  }

  state.hidSnapshot = snapshot;
}

/**
 * Compare two normalized HID snapshots for equality.
 * @param {HidSnapshot} left
 *   First snapshot.
 * @param {HidSnapshot} right
 *   Second snapshot.
 * @returns {boolean}
 *   True when the snapshots match.
 */
function sameHidSnapshot(left, right) {
  return (
    sameButtonSnapshots(left.buttons, right.buttons) &&
    sameNumberArray(left.axes, right.axes)
  );
}

/**
 * @param {ButtonSnapshot[]} left
 *   First button list.
 * @param {ButtonSnapshot[]} right
 *   Second button list.
 * @returns {boolean}
 *   True when each button snapshot matches.
 */
function sameButtonSnapshots(left, right) {
  return (
    left.length === right.length &&
    left.every((button, index) => sameButtonSnapshot(button, right[index]))
  );
}

/**
 * @param {ButtonSnapshot} left
 *   First button snapshot.
 * @param {ButtonSnapshot} right
 *   Second button snapshot.
 * @returns {boolean}
 *   True when the snapshots match.
 */
function sameButtonSnapshot(left, right) {
  return left.pressed === right.pressed && left.value === right.value;
}

/**
 * @param {number[]} left
 *   First list of numeric values.
 * @param {number[]} right
 *   Second list of numeric values.
 * @returns {boolean}
 *   True when the arrays match.
 */
function sameNumberArray(left, right) {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

/**
 * Convert a HID input report into a mapper-compatible snapshot.
 * @param {HidInputReportEventLike} event
 *   Input report emitted by a HID device.
 * @returns {HidSnapshot}
 *   Normalized snapshot used by the capture loop.
 */
function snapshotHidInputReport(event) {
  const bytes = readHidReportBytes(event);
  const isStandardJoyConReport = isStandardJoyConReportBytes(event, bytes);
  const buttonBytes = readJoyConButtonBytes(bytes, isStandardJoyConReport);
  const hatByte = readJoyConHatByte(bytes, isStandardJoyConReport);

  return {
    buttons: snapshotHidButtons(buttonBytes),
    axes: readJoyConAxes(hatByte),
  };
}

/**
 * Extract raw bytes from a WebHID report without trusting the event shape.
 * @param {HidInputReportEventLike | null | undefined} event
 *   Input report event supplied by the browser.
 * @returns {number[]}
 *   Report bytes, or an empty list for an incomplete event.
 */
function readHidReportBytes(event) {
  return Array.from(new Uint8Array(event?.data?.buffer ?? new ArrayBuffer(0)));
}

/**
 * Determine whether a report matches the standard Joy-Con layout.
 * @param {HidInputReportEventLike} event
 *   Input report emitted by a HID device.
 * @param {number[]} bytes
 *   Raw report bytes.
 * @returns {boolean}
 *   True when the report uses the Joy-Con normal input layout.
 */
function isStandardJoyConReportBytes(event, bytes) {
  return (event.reportId ?? bytes[0]) === 0x3f && bytes.length >= 4;
}

/**
 * Read button bytes from a Joy-Con report.
 * @param {number[]} bytes
 *   Raw report bytes.
 * @param {boolean} isStandardJoyConReport
 *   Whether the report uses the standard Joy-Con layout.
 * @returns {number[]}
 *   Button bytes to decode.
 */
function readJoyConButtonBytes(bytes, isStandardJoyConReport) {
  if (isStandardJoyConReport) {
    return bytes.slice(1, 3);
  }

  return bytes.slice(0, Math.min(2, bytes.length));
}

/**
 * Read the Joy-Con hat byte from a report.
 * @param {number[]} bytes
 *   Raw report bytes.
 * @param {boolean} isStandardJoyConReport
 *   Whether the report uses the standard Joy-Con layout.
 * @returns {number | null}
 *   Hat byte when available.
 */
function readJoyConHatByte(bytes, isStandardJoyConReport) {
  if (isStandardJoyConReport) {
    return bytes[3];
  }

  if (bytes.length <= 2) {
    return null;
  }

  return bytes[2];
}

/**
 * Convert an optional Joy-Con hat byte into axes.
 * @param {number | null} hatByte
 *   Hat byte when available.
 * @returns {number[]}
 *   Axis values to emit.
 */
function readJoyConAxes(hatByte) {
  if (hatByte === null) {
    return [];
  }

  return snapshotHidAxes(hatByte);
}

/**
 * Log a WebHID input report from a Joy-Con.
 * @param {HidDeviceLike} device
 *   HID device that emitted the report.
 * @param {HidInputReportEventLike} event
 *   Raw input report event.
 * @param {(...args: unknown[]) => void} log
 *   Injected logger.
 * @returns {void}
 *   Writes a concise debug line.
 */
function logHidReportEvent(device, event, log) {
  const bytes = readHidReportBytes(event);
  log('[joyConMapper:webhid]', 'report', {
    productName: device.productName,
    vendorId: device.vendorId,
    productId: device.productId,
    bytes,
  });
}

/**
 * Decode one or more HID bytes into button snapshots.
 * @param {number[]} buttonBytes
 *   Bitfields from a HID report.
 * @returns {ButtonSnapshot[]}
 *   Button snapshots usable by the mapper.
 */
function snapshotHidButtons(buttonBytes) {
  const masks = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80];
  return buttonBytes.flatMap(buttonByte =>
    masks.map(mask => {
      const pressed = Boolean(buttonByte & mask);
      let value = 0;
      if (pressed) {
        value = 1;
      }

      return { pressed, value };
    })
  );
}

/**
 * Decode the Joy-Con hat byte into normalized axis values.
 * @param {number} hatByte
 *   Discrete hat direction byte from a HID report.
 * @returns {number[]}
 *   Axis values normalized to the range used by the mapper.
 */
function snapshotHidAxes(hatByte) {
  const hat = hatByte & 0x0f;
  return [resolveHatXAxis(hat), resolveHatYAxis(hat)];
}

/**
 * Resolve the horizontal Joy-Con hat axis.
 * @param {number} hat
 *   Normalized hat value.
 * @returns {number}
 *   Axis value in the range -1 to 1.
 */
function resolveHatXAxis(hat) {
  if (hat === 5 || hat === 6 || hat === 7) {
    return -1;
  }

  if (hat === 1 || hat === 2 || hat === 3) {
    return 1;
  }

  return 0;
}

/**
 * Resolve the vertical Joy-Con hat axis.
 * @param {number} hat
 *   Normalized hat value.
 * @returns {number}
 *   Axis value in the range -1 to 1.
 */
function resolveHatYAxis(hat) {
  if (hat === 0 || hat === 1 || hat === 7) {
    return -1;
  }

  if (hat === 3 || hat === 4 || hat === 5) {
    return 1;
  }

  return 0;
}

/**
 * Log a WebHID device lifecycle event.
 * @param {'available' | 'connected' | 'disconnected'} status
 *   Device state to report.
 * @param {HidDeviceLike | null | undefined} device
 *   HID device being observed.
 * @param {(...args: unknown[]) => void} log
 *   Injected logger.
 * @returns {void}
 *   Writes a structured console log when a device exists.
 */
function logHidDeviceEvent(status, device, log) {
  if (!device) {
    return;
  }

  log('[joyConMapper:webhid]', status, {
    vendorId: device.vendorId,
    productId: device.productId,
    productName: device.productName,
    collections: device.collections?.length ?? 0,
    opened: device.opened,
  });
}

/**
 * @param {DOMHelpers} dom
 *   DOM helper facade that exposes the browser gamepad reader.
 * @returns {Gamepad[]}
 *   Connected gamepads exposed by the browser, or an empty array when unsupported.
 */
function readConnectedGamepads(dom) {
  return dom.getGamepads().filter(isConnectedGamepad);
}

/**
 * @param {Gamepad | null} gamepad
 *   Candidate gamepad from the browser API.
 * @returns {gamepad is Gamepad}
 *   Whether the candidate is a connected gamepad.
 */
function isConnectedGamepad(gamepad) {
  return Boolean(gamepad);
}

/**
 * @param {GamepadButton} button
 *   Raw browser gamepad button state.
 * @returns {ButtonSnapshot}
 *   Serializable pressed/value pair for later comparisons.
 */
function snapshotButton(button) {
  return {
    pressed: button.pressed,
    value: button.value,
  };
}

/**
 * @param {Gamepad | null | undefined} gamepad
 *   Live browser gamepad object to snapshot.
 * @returns {GamepadSnapshot | null}
 *   Serializable copy of button and axis values.
 */
function snapshotGamepad(gamepad) {
  if (!gamepad) {
    return null;
  }

  return {
    buttons: Array.from(gamepad.buttons, snapshotButton),
    axes: Array.from(gamepad.axes, value => Number(value.toFixed(4))),
  };
}

/**
 * @param {DOMHelpers} dom
 *   DOM helper facade for element construction.
 * @param {string} tag
 *   Tag name for the new element.
 * @param {ElementOptions} [options]
 *   Optional class and text content to apply.
 * @returns {HTMLElement}
 *   Newly created DOM element.
 */
function createElement(dom, tag, options = {}) {
  const element = dom.createElement(tag);
  applyCreatedElementOptions(dom, element, options);
  return element;
}

/**
 * @param {DOMHelpers} dom
 *   DOM helper facade for element construction.
 * @param {HTMLElement} element
 *   Element being configured.
 * @param {ElementOptions | undefined} options
 *   Optional class and text content to apply.
 * @returns {void}
 *   Applies normalized options to the new element.
 */
function applyCreatedElementOptions(dom, element, options) {
  const normalizedOptions = options ?? EMPTY_ELEMENT_OPTIONS;
  applyElementClassName(dom, element, normalizedOptions.className);
  applyElementText(dom, element, normalizedOptions.text);
}

/**
 * @param {DOMHelpers} dom
 *   DOM helper facade for element construction.
 * @param {HTMLElement} element
 *   Element being configured.
 * @param {string | undefined} className
 *   Optional class name to assign.
 * @returns {void}
 */
function applyElementClassName(dom, element, className) {
  if (!className) {
    return;
  }

  dom.setClassName(element, className);
}

/**
 * @param {DOMHelpers} dom
 *   DOM helper facade for element construction.
 * @param {HTMLElement} element
 *   Element being configured.
 * @param {string | undefined} text
 *   Optional text content to assign.
 * @returns {void}
 */
function applyElementText(dom, element, text) {
  if (typeof text !== 'string') {
    return;
  }

  dom.setTextContent(element, text);
}

/**
 * @param {CaptureResult | null | undefined} mapping
 *   Stored capture metadata for one mapper control.
 * @returns {string}
 *   Human-readable label used in the mapper list.
 */
function describeCapture(mapping) {
  if (!mapping) {
    return 'optional';
  }

  return describeMappedCapture(mapping);
}

/**
 * @param {CaptureResult} mapping
 *   Stored capture metadata for one mapper control.
 * @returns {string}
 *   Human-readable label for button or axis mappings.
 */
function describeMappedCapture(mapping) {
  if (mapping.type === 'button') {
    return `button ${mapping.index}`;
  }

  return describeAxisCapture(mapping);
}

/**
 * @param {{ axis: number, direction: 'negative' | 'positive' }} mapping
 *   Axis capture metadata for one mapper control.
 * @returns {string}
 *   Human-readable axis mapping label.
 */
function describeAxisCapture(mapping) {
  if (mapping.direction === 'negative') {
    return `axis ${mapping.axis} -`;
  }

  return `axis ${mapping.axis} +`;
}

/**
 * @param {DOMHelpers} dom - Shared DOM helper facade.
 * @returns {StoredMapperState}
 *   Persisted mappings and skipped controls from local storage.
 */
function readStoredMapperState(dom) {
  try {
    return normalizeStoredMapperState(
      readMapperStorageEntry(readStoredMapperRoot(dom))
    );
  } catch {
    return EMPTY_MAPPER_STATE;
  }
}

/**
 * @param {DOMHelpers} dom - Shared DOM helper facade.
 * @returns {Record<string, unknown>}
 *   Parsed local-storage root payload for mapper state.
 */
function readStoredMapperRoot(dom) {
  return parseStoredMapperRoot(
    dom.globalThis.localStorage?.getItem(PERMANENT_DATA_KEY)
  );
}

/**
 * @param {string | null | undefined} serializedRoot
 *   Serialized local-storage root payload.
 * @returns {Record<string, unknown>}
 *   Parsed local-storage root payload for mapper state.
 */
function parseStoredMapperRoot(serializedRoot) {
  return /** @type {Record<string, unknown>} */ (
    JSON.parse(serializedRoot ?? '{}')
  );
}

/**
 * @param {Record<string, unknown> | null | undefined} root
 *   Parsed local-storage root payload.
 * @returns {Record<string, unknown> | null | undefined}
 *   Mapper-specific storage payload, if present.
 */
function readMapperStorageEntry(root) {
  return /** @type {Record<string, unknown> | null | undefined} */ (
    root?.[MAPPER_STORAGE_KEY]
  );
}

/**
 * @param {Record<string, unknown> | null | undefined} stored
 *   Candidate mapper-specific storage payload.
 * @returns {StoredMapperState}
 *   Normalized mapper storage state.
 */
function normalizeStoredMapperState(stored) {
  if (!isObjectLike(stored)) {
    return EMPTY_MAPPER_STATE;
  }

  return {
    mappings: normalizeStoredMappings(stored.mappings),
    skippedControls: normalizeSkippedControls(stored.skippedControls),
  };
}

/**
 * @param {unknown} value
 *   Candidate value that might be object-like.
 * @returns {value is Record<string, unknown>}
 *   Whether the value is an object.
 */
function isObjectLike(value) {
  return Boolean(value) && typeof value === 'object';
}

/**
 * @param {unknown} mappings
 *   Candidate stored mappings payload.
 * @returns {Record<string, unknown>}
 *   Normalized stored mappings object.
 */
function normalizeStoredMappings(mappings) {
  if (!isObjectLike(mappings)) {
    return {};
  }

  return /** @type {Record<string, unknown>} */ (mappings);
}

/**
 * @param {unknown} skippedControls
 *   Candidate stored skipped-controls payload.
 * @returns {string[]}
 *   Normalized skipped-controls list.
 */
function normalizeSkippedControls(skippedControls) {
  if (!Array.isArray(skippedControls)) {
    return [];
  }

  return skippedControls;
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {MapperControl} control
 *   Candidate mapper control being evaluated.
 * @returns {boolean}
 *   Whether the control is still pending mapping.
 */
function isControlPending(state, control) {
  return (
    !state.stored.mappings[control.key] &&
    !state.stored.skippedControls.includes(control.key)
  );
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {number}
 *   Index of the first unmapped, unskipped control or `-1`.
 */
function firstPendingIndex(state) {
  return CONTROLS.findIndex(control => isControlPending(state, control));
}

/**
 * @param {GamepadSnapshot | null} previous
 *   Previous gamepad snapshot.
 * @param {GamepadSnapshot | null} current
 *   Current gamepad snapshot.
 * @returns {ButtonCapture | null}
 *   Strongest newly pressed button capture, if detected.
 */
function detectButtonCapture(previous, current) {
  if (!previous || !current) {
    return null;
  }

  return current.buttons.reduce(makeButtonCaptureReducer(previous), null);
}

/**
 * @param {GamepadSnapshot | null} previous
 *   Previous gamepad snapshot.
 * @param {GamepadSnapshot | null} current
 *   Current gamepad snapshot.
 * @returns {boolean}
 *   Whether button capture cannot run because one snapshot is missing.
 */
function isMissingButtonSnapshots(previous, current) {
  return !previous || !current;
}

/**
 * @param {GamepadSnapshot} previous
 *   Previous gamepad snapshot.
 * @returns {(best: ButtonCapture | null, button: ButtonSnapshot, index: number) => ButtonCapture | null}
 *   Reducer for selecting the strongest button capture across all buttons.
 */
function makeButtonCaptureReducer(previous) {
  return (best, button, index) =>
    selectStrongerButtonCapture(
      best,
      getButtonCaptureCandidate(
        button,
        previous.buttons[index] ?? { pressed: false, value: 0 },
        index
      )
    );
}

/**
 * @param {ButtonSnapshot} button
 *   Current button snapshot.
 * @param {ButtonSnapshot} oldButton
 *   Previous button snapshot.
 * @returns {boolean}
 *   Whether the button became newly pressed.
 */
function becamePressed(button, oldButton) {
  return button.pressed && !oldButton.pressed;
}

/**
 * @param {ButtonSnapshot} button
 *   Current button snapshot.
 * @param {ButtonSnapshot} oldButton
 *   Previous button snapshot.
 * @returns {boolean}
 *   Whether the button crossed the configured capture threshold.
 */
function crossedButtonThreshold(button, oldButton) {
  return button.value >= BUTTON_THRESHOLD && oldButton.value < BUTTON_THRESHOLD;
}

/**
 * @param {ButtonSnapshot} button
 *   Current button snapshot.
 * @param {ButtonSnapshot} oldButton
 *   Previous button snapshot.
 * @returns {boolean}
 *   Whether the button should be considered a capture candidate.
 */
function hasButtonCaptureTransition(button, oldButton) {
  return (
    becamePressed(button, oldButton) ||
    crossedButtonThreshold(button, oldButton)
  );
}

/**
 * @param {ButtonSnapshot} button
 *   Current button snapshot.
 * @param {ButtonSnapshot} oldButton
 *   Previous button snapshot.
 * @param {number} index
 *   Current button index.
 * @returns {ButtonCapture | null}
 *   Capture candidate for this button, if it qualifies.
 */
function getButtonCaptureCandidate(button, oldButton, index) {
  if (!hasButtonCaptureTransition(button, oldButton)) {
    return null;
  }

  return { type: 'button', index, value: button.value };
}

/**
 * @param {ButtonCapture | null} best
 *   Current strongest capture.
 * @param {ButtonCapture | null} candidate
 *   Candidate capture to compare.
 * @returns {ButtonCapture | null}
 *   Stronger button capture.
 */
function selectStrongerButtonCapture(best, candidate) {
  if (!candidate) {
    return best;
  }

  return selectCapturedButton(best, candidate);
}

/**
 * @param {ButtonCapture | null} best
 *   Current strongest capture.
 * @param {ButtonCapture} candidate
 *   Candidate capture to compare.
 * @returns {ButtonCapture}
 *   Stronger candidate capture.
 */
function selectCapturedButton(best, candidate) {
  if (!best) {
    return candidate;
  }

  return pickStrongerButtonCapture(candidate, best);
}

/**
 * @param {ButtonCapture} candidate
 *   Candidate capture to compare.
 * @param {ButtonCapture} best
 *   Current strongest capture.
 * @returns {boolean}
 *   Whether the candidate should replace the current best capture.
 */
function isStrongerButtonCapture(candidate, best) {
  return candidate.value > best.value;
}

/**
 * @param {ButtonCapture} candidate
 *   Candidate capture to compare.
 * @param {ButtonCapture} best
 *   Current strongest capture.
 * @returns {ButtonCapture}
 *   Stronger of the two button captures.
 */
function pickStrongerButtonCapture(candidate, best) {
  if (isStrongerButtonCapture(candidate, best)) {
    return candidate;
  }

  return best;
}

/**
 * @param {number} value
 *   Current axis value.
 * @param {'negative' | 'positive'} expectedDirection
 *   Direction the active control expects.
 * @returns {boolean}
 *   Whether the axis currently points far enough in the expected direction.
 */
function axisMatchesDirection(value, expectedDirection) {
  if (expectedDirection === 'positive') {
    return value >= AXIS_THRESHOLD;
  }

  return value <= -AXIS_THRESHOLD;
}

/**
 * @param {number} delta
 *   Difference between the current and previous axis value.
 * @param {'negative' | 'positive'} expectedDirection
 *   Direction the active control expects.
 * @returns {number}
 *   Direction-aware delta magnitude.
 */
function directionalDelta(delta, expectedDirection) {
  if (expectedDirection === 'positive') {
    return delta;
  }

  return -delta;
}

/**
 * @param {GamepadSnapshot | null} previous
 *   Previous gamepad snapshot.
 * @param {GamepadSnapshot | null} current
 *   Current gamepad snapshot.
 * @returns {boolean}
 *   Whether both snapshots are available for axis comparison.
 */
function hasAxisSnapshots(previous, current) {
  return previous !== null && current !== null;
}

/**
 * @param {GamepadSnapshot | null} previous
 *   Previous gamepad snapshot.
 * @param {GamepadSnapshot | null} current
 *   Current gamepad snapshot.
 * @param {'negative' | 'positive'} expectedDirection
 *   Direction the active control expects.
 * @returns {AxisCapture | null}
 *   Strongest axis movement capture, if detected.
 */
function detectAxisCapture(previous, current, expectedDirection) {
  if (!previous || !current) {
    return null;
  }

  return findStrongestAxisCapture(current.axes, previous, expectedDirection);
}

/**
 * @param {number} oldValue
 *   Previous axis value.
 * @param {number} value
 *   Current axis value.
 * @param {'negative' | 'positive'} expectedDirection
 *   Direction the active control expects.
 * @returns {boolean}
 *   Whether the axis changed enough in the expected direction.
 */
function hasAxisCaptureDelta(oldValue, value, expectedDirection) {
  const delta = value - oldValue;
  return directionalDelta(delta, expectedDirection) > AXIS_DELTA_THRESHOLD;
}

/**
 * @param {number} value
 *   Current axis value.
 * @param {{ oldValue: number, expectedDirection: 'negative' | 'positive' }} context
 *   Previous axis value and direction context.
 * @returns {boolean}
 *   True when the axis still matches the expected direction and moved enough.
 */
function isAxisCaptureCandidate(value, context) {
  const { oldValue, expectedDirection } = context;
  return (
    axisMatchesDirection(value, expectedDirection) &&
    hasAxisCaptureDelta(oldValue, value, expectedDirection)
  );
}

/**
 * @param {number} value
 *   Current axis value.
 * @param {number} axis
 *   Current axis index.
 * @param {{ oldValue: number, expectedDirection: 'negative' | 'positive' }} context
 *   Previous axis value and direction context.
 * @returns {AxisCapture | null}
 *   Capture candidate for this axis, if it qualifies.
 */
function getAxisCaptureCandidate(value, axis, context) {
  if (!isAxisCaptureCandidate(value, context)) {
    return null;
  }

  const { expectedDirection } = context;
  return {
    type: 'axis',
    axis,
    direction: expectedDirection,
    magnitude: Math.abs(value),
  };
}

/**
 * @param {number[]} axes
 *   Current axis values.
 * @param {GamepadSnapshot} previous
 *   Previous gamepad snapshot.
 * @param {'negative' | 'positive'} expectedDirection
 *   Direction the active control expects.
 * @returns {AxisCapture | null}
 *   Strongest qualifying axis capture, if any.
 */
function findStrongestAxisCapture(axes, previous, expectedDirection) {
  return axes.reduce((best, value, axis) => {
    const oldValue = previous.axes[axis] ?? 0;
    const candidate = getAxisCaptureCandidate(value, axis, {
      oldValue,
      expectedDirection,
    });
    return mergeAxisCaptureCandidate(best, candidate);
  }, /** @type {AxisCapture | null} */ (null));
}

/**
 * @param {AxisCapture | null} best
 *   Current strongest capture.
 * @param {AxisCapture | null} candidate
 *   Candidate capture to compare.
 * @returns {AxisCapture | null}
 *   Stronger capture after considering the candidate.
 */
function mergeAxisCaptureCandidate(best, candidate) {
  if (!candidate) {
    return best;
  }

  return selectStrongerAxisCapture(best, candidate);
}

/**
 * @param {AxisCapture | null} best
 *   Current strongest capture.
 * @param {AxisCapture} candidate
 *   Candidate capture to compare.
 * @returns {AxisCapture}
 *   Stronger axis capture.
 */
function selectStrongerAxisCapture(best, candidate) {
  if (!best) {
    return candidate;
  }

  if (candidate.magnitude > best.magnitude) {
    return candidate;
  }

  return best;
}

/**
 * @param {string} action
 *   Mapper action name written into the hidden toy input.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {Record<string, unknown>} [extra]
 *   Additional payload properties for the action.
 * @returns {Record<string, unknown>}
 *   Serialized action payload for the toy runtime.
 */
function buildPayload(action, state, extra = {}) {
  return attachCurrentControlKey({ action, ...extra }, state);
}

/**
 * @param {Record<string, unknown>} payload
 *   Partially built payload to mutate.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {Record<string, unknown>}
 *   Payload augmented with the active control key, if any.
 */
function attachCurrentControlKey(payload, state) {
  const controlKey = getCurrentControlKey(state);
  if (!controlKey) {
    return payload;
  }

  payload.currentControlKey = controlKey;
  return payload;
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {string | null}
 *   Active control key, if present.
 */
function getCurrentControlKey(state) {
  const control = state.currentControl;
  if (!control) {
    return null;
  }

  return control.key;
}

/**
 * @param {MapperControl} control
 *   Control currently being rendered.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {CaptureResult | null}
 *   Stored capture mapping for the control, if present.
 */
function getStoredControlCapture(control, state) {
  const capture = state.stored.mappings[control.key];
  if (!capture) {
    return null;
  }

  return /** @type {CaptureResult} */ (capture);
}

const ROW_STATE_VALUE_TEXT = {
  active: 'listening...',
  done: 'mapped',
  optional: 'optional',
  skipped: 'skipped',
};

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {number} index
 *   Control index within the ordered list.
 * @returns {'active' | 'optional'}
 *   Active/optional row state for an unmapped control.
 */
function getPendingRowState(state, index) {
  if (!state.started) {
    return 'optional';
  }

  return getPendingRowStateForStarted(state, index);
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {number} index
 *   Control index within the ordered list.
 * @returns {'active' | 'optional'}
 *   State for an in-flight control after input capture has started.
 */
function getPendingRowStateForStarted(state, index) {
  if (state.currentIndex === index) {
    return 'active';
  }

  return 'optional';
}

/**
 * @param {MapperControl} control
 *   Control currently being rendered.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {number} index
 *   Control index within the ordered list.
 * @returns {'skipped' | 'active' | 'optional'}
 *   Row state for an unmapped control.
 */
function getUnmappedRowState(control, state, index) {
  if (state.stored.skippedControls.includes(control.key)) {
    return 'skipped';
  }

  return getPendingRowState(state, index);
}

/**
 * @param {MapperControl} control
 *   Control currently being rendered.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {number} index
 *   Control index within the ordered list.
 * @returns {'done' | 'skipped' | 'active' | 'optional'}
 *   Row state for class and value rendering.
 */
function getRowState(control, state, index) {
  if (getStoredControlCapture(control, state)) {
    return 'done';
  }

  return getUnmappedRowState(control, state, index);
}

/**
 * @param {MapperControl} control
 *   Control currently being rendered.
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {number} index
 *   Control index within the ordered list.
 * @returns {string}
 *   Row value label for mapped, skipped, active, or optional states.
 */
function getRowValueText(control, state, index) {
  const capture = getStoredControlCapture(control, state);
  if (capture) {
    return describeCapture(capture);
  }

  const rowState = getRowState(control, state, index);
  return ROW_STATE_VALUE_TEXT[rowState];
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {void}
 */
function renderMapperList(state) {
  domRemoveAllChildren(state.dom, state.list);

  CONTROLS.forEach((control, index) => {
    const row = createElement(state.dom, 'div', {
      className: 'joycon-mapper-row',
    });
    const rowState = getRowState(control, state, index);
    if (rowState !== 'optional') {
      row.classList.add(rowState);
    }

    const name = createElement(state.dom, 'div', {
      className: 'joycon-mapper-name',
      text: control.label,
    });
    const value = createElement(state.dom, 'div', {
      className: 'joycon-mapper-value',
      text: getRowValueText(control, state, index),
    });
    state.dom.appendChild(row, name);
    state.dom.appendChild(row, value);
    state.dom.appendChild(state.list, row);
  });
}

/**
 * @param {DOMHelpers} dom
 *   DOM helper facade for element mutation.
 * @param {HTMLElement} node
 *   Parent node whose children should be removed.
 * @returns {void}
 */
function domRemoveAllChildren(dom, node) {
  dom.removeAllChildren(node);
}

/**
 * @returns {{ prompt: string, subprompt: string }}
 *   Prompt copy for a disconnected gamepad state.
 */
function getDisconnectedPromptCopy() {
  return {
    prompt: 'Connect a gamepad to begin',
    subprompt: 'The mapper will resume as soon as the left Joy-Con appears.',
  };
}

/**
 * @returns {{ prompt: string, subprompt: string }}
 *   Prompt copy for a ready-to-start mapping state.
 */
function getReadyPromptCopy() {
  return {
    prompt: 'Ready to map the left Joy-Con',
    subprompt:
      'Press Start Mapping. Every control is optional and can be skipped.',
  };
}

/**
 * @returns {{ prompt: string, subprompt: string }}
 *   Prompt copy for a completed mapping state.
 */
function getCompletePromptCopy() {
  return {
    prompt: 'Mapping complete',
    subprompt:
      'The saved mapping is persisted locally and shown in the output panel.',
  };
}

/**
 * @param {MapperControl} control
 *   Active mapper control.
 * @returns {{ prompt: string, subprompt: string }}
 *   Prompt copy for the active control state.
 */
function getActivePromptCopy(control) {
  return {
    prompt: `Press ${control.label}`,
    subprompt: getActivePromptText(control),
  };
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {boolean}
 *   Whether all controls have been processed or no current control remains.
 */
function isPromptComplete(state) {
  if (state.currentIndex >= CONTROLS.length) {
    return true;
  }

  return state.currentControl === null;
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {{ prompt: string, subprompt: string }}
 *   Prompt copy after mapping has started.
 */
function getStartedPromptCopy(state) {
  if (isPromptComplete(state)) {
    return getCompletePromptCopy();
  }

  return getActivePromptCopy(
    /** @type {MapperControl} */ (state.currentControl)
  );
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {{ prompt: string, subprompt: string }}
 *   Prompt copy when a gamepad is connected.
 */
function getConnectedPromptCopy(state) {
  if (!state.started) {
    return getReadyPromptCopy();
  }

  return getStartedPromptCopy(state);
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {void}
 */
function renderPrompt(state) {
  const gamepad = hasConnectedController(state);
  let copy = getDisconnectedPromptCopy();
  if (gamepad) {
    copy = getConnectedPromptCopy(state);
  }

  state.dom.setTextContent(state.prompt, copy.prompt);
  state.dom.setTextContent(state.subprompt, copy.subprompt);
}

/**
 * @param {MapperControl} control
 *   Active mapper control.
 * @returns {string}
 *   Prompt text for the current control type.
 */
function getActivePromptText(control) {
  if (control.type === 'button') {
    return 'The next newly pressed gamepad button will be saved for this control, or click Skip Current.';
  }

  return 'Move the stick in the highlighted direction until the mapper captures it, or click Skip Current.';
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {void}
 */
function renderMeta(state) {
  const gamepad = currentPad(state.dom);
  const connected = hasConnectedController(state);
  state.dot.classList.toggle('connected', connected);
  state.dom.setTextContent(
    state.statusText,
    getGamepadStatusText(gamepad, connected)
  );
  state.dom.setTextContent(state.metaIndex, getGamepadIndexText(gamepad));
  state.dom.setTextContent(state.metaId, getGamepadIdText(gamepad));
}

/**
 * @param {Gamepad | null} gamepad
 *   Connected gamepad, if present.
 * @param {boolean} connected
 *   Whether any controller source is connected.
 * @returns {string}
 *   UI status text for gamepad presence.
 */
function getGamepadStatusText(gamepad, connected = Boolean(gamepad)) {
  if (connected) {
    return 'Gamepad detected';
  }

  return 'Waiting for gamepad';
}

/**
 * @param {Gamepad | null} gamepad
 *   Connected gamepad, if present.
 * @returns {string}
 *   UI metadata line for gamepad index.
 */
function getGamepadIndexText(gamepad) {
  if (!gamepad) {
    return 'Index: -';
  }

  return `Index: ${String(gamepad.index)}`;
}

/**
 * @param {Gamepad | null} gamepad
 *   Connected gamepad, if present.
 * @returns {string}
 *   UI metadata line for gamepad id.
 */
function getGamepadIdText(gamepad) {
  if (!gamepad) {
    return 'ID: -';
  }

  return `ID: ${gamepad.id}`;
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {void}
 */
function refreshStoredState(state) {
  state.stored = readStoredMapperState(state.dom);
  state.currentIndex = getRefreshedCurrentIndex(state);
  state.currentControl = CONTROLS[state.currentIndex] ?? null;
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {number}
 *   Current index that should be used after refreshing stored state.
 */
function getRefreshedCurrentIndex(state) {
  if (state.started) {
    return state.currentIndex;
  }

  return normalizePendingIndex(firstPendingIndex(state));
}

/**
 * @param {number} pendingIndex
 *   Candidate pending control index.
 * @returns {number}
 *   Normalized pending index or completion marker.
 */
function normalizePendingIndex(pendingIndex) {
  if (pendingIndex === -1) {
    return CONTROLS.length;
  }

  return pendingIndex;
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {void}
 */
function syncCurrentControlFromIndex(state) {
  state.currentControl = CONTROLS[state.currentIndex] ?? null;
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {void}
 */
function startMapping(state) {
  state.started = true;
  state.currentIndex = normalizePendingIndex(firstPendingIndex(state));
  syncCurrentControlFromIndex(state);
  state.previousSnapshot = toGamepadSnapshot(currentControllerSnapshot(state));
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {void}
 */
function ensureStarted(state) {
  if (state.started) {
    return;
  }

  state.started = true;
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {void}
 */
function render(state) {
  refreshStoredState(state);
  renderMeta(state);
  renderPrompt(state);
  renderMapperList(state);
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {void}
 */
function advanceToNextControl(state) {
  const nextIndex = CONTROLS.findIndex((control, index) =>
    isPendingControlAfterIndex(state, control, index)
  );

  state.currentIndex = normalizePendingIndex(nextIndex);
  state.currentControl = CONTROLS[state.currentIndex] ?? null;
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {MapperControl} control
 *   Candidate mapper control being evaluated.
 * @param {number} index
 *   Current control index.
 * @returns {boolean}
 *   Whether the control is pending and sits after the active index.
 */
function isPendingControlAfterIndex(state, control, index) {
  return index > state.currentIndex && isControlPending(state, control);
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {CaptureResult} capture
 *   Captured button or axis mapping for the active control.
 * @returns {void}
 */
function captureCurrentControl(state, capture) {
  syncToyInput({
    dom: state.dom,
    textInput: state.textInput,
    autoSubmitCheckbox: state.autoSubmitCheckbox,
    payload: buildPayload('capture', state, { capture }),
  });
  advanceToNextControl(state);
  render(state);
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {void}
 */
function maybeCapture(state) {
  if (shouldSkipCapture(state)) {
    return;
  }

  updateCaptureState(
    state,
    toGamepadSnapshot(currentControllerSnapshot(state))
  );
}

/**
 * Convert a gamepad or HID snapshot into the mapper's button/axis snapshot.
 * @param {GamepadSnapshot | HidSnapshot | null} snapshot
 *   Source snapshot from any supported controller API.
 * @returns {GamepadSnapshot | null}
 *   Normalized mapper snapshot.
 */
function toGamepadSnapshot(snapshot) {
  if (!snapshot) {
    return null;
  }

  return {
    buttons: snapshot.buttons.map(normalizeButtonSnapshot),
    axes: snapshot.axes.map(normalizeAxisValue),
  };
}

/**
 * Normalize a button snapshot so button values stay in the mapper's expected range.
 * @param {ButtonSnapshot} snapshot
 *   Raw button snapshot from the browser or HID decoder.
 * @returns {ButtonSnapshot}
 *   Normalized button snapshot.
 */
function normalizeButtonSnapshot(snapshot) {
  return {
    pressed: snapshot.pressed === true,
    value: Number(snapshot.value) || 0,
  };
}

/**
 * Normalize an axis value before capture comparisons run.
 * @param {number} value
 *   Raw axis value.
 * @returns {number}
 *   Rounded axis value.
 */
function normalizeAxisValue(value) {
  return Number(value.toFixed(4));
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @returns {boolean}
 *   Whether capture polling should be skipped.
 */
function shouldSkipCapture(state) {
  return !state.started || !state.currentControl;
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {GamepadSnapshot | null} snapshot
 *   Current gamepad snapshot.
 * @returns {void}
 */
function updateCaptureState(state, snapshot) {
  const capture = detectCurrentControlCapture(state, snapshot);

  if (capture) {
    captureCurrentControl(state, capture);
  }

  state.previousSnapshot = snapshot;
}

/**
 * @param {MapperState} state
 *   Current Joy-Con mapper runtime state.
 * @param {GamepadSnapshot | null} snapshot
 *   Current gamepad snapshot.
 * @returns {CaptureResult | null}
 *   Capture for the active control, if one is present.
 */
function detectCurrentControlCapture(state, snapshot) {
  const currentControl = state.currentControl;
  if (!currentControl) {
    return null;
  }

  if (currentControl.type === 'button') {
    return detectButtonCapture(state.previousSnapshot, snapshot);
  }

  return detectAxisCapture(
    state.previousSnapshot,
    snapshot,
    /** @type {'negative' | 'positive'} */ (currentControl.direction)
  );
}

/**
 * @param {{
 *   dom: DOMHelpers,
 *   element: HTMLElement,
 *   handler: (event: Event) => void,
 *   disposers: Array<() => void>
 * }} options
 *   Click registration inputs.
 * @returns {void}
 */
function registerClick(options) {
  const { dom, element, handler, disposers } = options;
  dom.addEventListener(element, 'click', handler);
  disposers.push(() => dom.removeEventListener(element, 'click', handler));
}

/**
 * @param {DOMHelpers} dom
 *   DOM helper facade for style injection.
 * @param {HTMLElement} form
 *   Form shell that owns the mapper UI.
 * @returns {void}
 */
function injectStyles(dom, form) {
  const style = createElement(dom, 'style', {
    text: `
    .${DENDRITE_FORM_CLASS}.joycon-mapper-form {
      display: grid;
      gap: var(--cell-h);
      width: 100%;
      margin: var(--cell-h) 0 0;
    }
    .joycon-mapper-hero {
      display: grid;
      gap: 0 1ch;
      color: inherit;
    }
    .joycon-mapper-status {
      display: flex;
      align-items: center;
      gap: 0 1ch;
      color: var(--muted);
      font-weight: 700;
      text-transform: lowercase;
    }
    .joycon-mapper-dot {
      width: 1ch;
      height: 1ch;
      background: var(--terminal-warning);
      flex: 0 0 auto;
    }
    .joycon-mapper-dot.connected {
      background: var(--terminal-success);
    }
    .joycon-mapper-prompt {
      color: var(--terminal-heading);
      font-size: 16px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .joycon-mapper-subprompt {
      color: var(--terminal-fg);
      line-height: var(--cell-h);
    }
    .joycon-mapper-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1ch;
    }
    .joycon-mapper-actions button {
      border: 0;
      box-shadow: inset 0 0 0 1px var(--terminal-border);
      border-radius: 0;
      padding: 0 1ch;
      background: var(--terminal-panel);
      color: var(--terminal-accent);
      cursor: pointer;
      font: inherit;
      line-height: var(--cell-h);
    }
    .joycon-mapper-actions .primary {
      background: var(--terminal-accent);
      color: var(--bg);
      font-weight: 700;
    }
    .joycon-mapper-meta {
      display: grid;
      gap: 0;
      color: var(--muted);
      font-size: inherit;
    }
    .joycon-mapper-list {
      display: grid;
      box-shadow: inset 0 1px var(--rule), inset 0 -1px var(--rule);
    }
    .joycon-mapper-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 1ch;
      box-shadow: inset 0 1px var(--rule);
      align-items: baseline;
    }
    .joycon-mapper-row:first-child {
      box-shadow: none;
    }
    .joycon-mapper-row.active {
      background: rgba(0, 255, 255, 0.08);
      color: var(--terminal-heading);
    }
    .joycon-mapper-row.done .joycon-mapper-value {
      color: var(--terminal-success);
    }
    .joycon-mapper-row.skipped .joycon-mapper-value {
      color: var(--terminal-key-muted);
    }
    .joycon-mapper-name {
      font-weight: 700;
      color: inherit;
    }
    .joycon-mapper-value {
      color: var(--terminal-fg);
      font-family: inherit;
      text-transform: lowercase;
    }
  `,
  });
  dom.appendChild(form, style);
}

/**
 * Append every child element to its parent using the DOM helper.
 * @param {DOMHelpers} dom DOM helper facade for element lifecycle.
 * @param {Element} parent Parent element that should receive the children.
 * @param {Element[]} children Children to append to the parent element.
 * @returns {void}
 */
function appendChildren(dom, parent, children) {
  children.forEach(child => dom.appendChild(parent, child));
}

/**
 * Invoke every registered disposer.
 * @param {Array<() => void>} disposers Callbacks to clean up when the mapper is disposed.
 * @returns {void}
 */
function disposeAll(disposers) {
  for (const dispose of disposers) {
    dispose();
  }
}

/**
 * Extract the key from a control if it still exists.
 * @param {MapperControl | null} control Control that was skipped.
 * @returns {string | null} The control key or null if no control was active.
 */
function getSkippedControlKey(control) {
  if (!control) {
    return null;
  }

  return control.key;
}

/**
 * Start the periodic capture loop and register the disposer.
 * @param {MapperState} state Mapper state that tracks the current capture session.
 * @param {Array<() => void>} disposers Cleanup callbacks that should clear the interval.
 * @returns {void} Ensures the capture interval is scheduled and cleared when disposed.
 */
function startJoyConCaptureLoop(state, disposers) {
  const intervalId = state.dom.setInterval(() => maybeCapture(state), 50);
  disposers.push(() => state.dom.clearInterval(intervalId));
}

/**
 * Schedule the initial payload sync using requestAnimationFrame when available.
 * @param {DOMHelpers} dom DOM helper facade for the mapper.
 * @param {HTMLInputElement} textInput Hidden input that mirrors mapper payloads.
 * @param {MapperState} state The mapper state whose payload should be sent.
 * @returns {void} Schedules the initial sync payload if the browser supports requestAnimationFrame.
 */
function queueJoyConInitialSync(dom, textInput, state) {
  dom.requestAnimationFrame(() => {
    syncToyInput({
      dom,
      textInput,
      autoSubmitCheckbox: state.autoSubmitCheckbox,
      payload: buildPayload('initialize', state),
    });
  });
}

export const joyConMapperTestOnly = {
  getClosestArticle,
  getAutoSubmitCheckbox,
  dispatchChangeEvent,
  enableAutoSubmit,
  syncToyInput,
  currentPad,
  currentHidSnapshot,
  currentControllerSnapshot,
  hasConnectedController,
  initializeWebHidCapture,
  requestAndOpenJoyConDevices,
  createElement,
  applyCreatedElementOptions,
  applyElementClassName,
  applyElementText,
  readStoredMapperState,
  readStoredMapperRoot,
  parseStoredMapperRoot,
  readMapperStorageEntry,
  normalizeStoredMappings,
  normalizeSkippedControls,
  isObjectLike,
  isControlPending,
  firstPendingIndex,
  becamePressed,
  getButtonCaptureCandidate,
  selectCapturedButton,
  isStrongerButtonCapture,
  pickStrongerButtonCapture,
  describeCapture,
  normalizeStoredMapperState,
  detectButtonCapture,
  detectAxisCapture,
  axisMatchesDirection,
  directionalDelta,
  hasAxisCaptureDelta,
  getAxisCaptureCandidate,
  buildPayload,
  getStoredControlCapture,
  getPendingRowStateForStarted,
  selectStrongerButtonCapture,
  selectStrongerAxisCapture,
  attachCurrentControlKey,
  getCurrentControlKey,
  getPendingRowState,
  getRowState,
  getRowValueText,
  getDisconnectedPromptCopy,
  getReadyPromptCopy,
  getCompletePromptCopy,
  getActivePromptCopy,
  getGamepadStatusText,
  getGamepadIndexText,
  getGamepadIdText,
  normalizePendingIndex,
  getRefreshedCurrentIndex,
  refreshStoredState,
  syncCurrentControlFromIndex,
  maybeCapture,
  registerClick,
  appendChildren,
  disposeAll,
  startJoyConCaptureLoop,
  queueJoyConInitialSync,
  injectStyles,
  getSkippedControlKey,
  crossedButtonThreshold,
  hasButtonCaptureTransition,
  isMissingButtonSnapshots,
  makeButtonCaptureReducer,
  hasAxisSnapshots,
  mergeAxisCaptureCandidate,
  isPromptComplete,
  getStartedPromptCopy,
  getConnectedPromptCopy,
  render,
  renderPrompt,
  renderMeta,
  renderMapperList,
  getActivePromptText,
  ensureStarted,
  startMapping,
  advanceToNextControl,
  isPendingControlAfterIndex,
  sameButtonSnapshots,
  sameButtonSnapshot,
  sameNumberArray,
  openGrantedJoyConDevice,
  attachHidDeviceListener,
  updateHidSnapshot,
  sameHidSnapshot,
  snapshotHidInputReport,
  readHidReportBytes,
  readJoyConButtonBytes,
  readJoyConHatByte,
  resolveHatXAxis,
  resolveHatYAxis,
  logHidDeviceEvent,
  logHidReportEvent,
  snapshotHidButtons,
  snapshotHidAxes,
  snapshotGamepad,
  toGamepadSnapshot,
  normalizeButtonSnapshot,
  normalizeAxisValue,
  captureCurrentControl,
  shouldSkipCapture,
  updateCaptureState,
  detectCurrentControlCapture,
  handleJoyConMapperSkip,
  handleJoyConMapperReset,
  handleJoyConMapperStart,
  initializeJoyConMapperRuntime,
};

/**
 * Start mapping, sync the payload, and render the updated state.
 * @param {MapperState} state The mapper state shared between the buttons and capture loop.
 */
function handleJoyConMapperStart(state) {
  const { dom, textInput, autoSubmitCheckbox } = state;

  startMapping(state);
  void requestAndOpenJoyConDevices(state, state.disposers);
  syncToyInput({
    dom,
    textInput,
    autoSubmitCheckbox,
    payload: buildPayload('initialize', state),
  });
  render(state);
}

/**
 * Advance past the current control while syncing the skip payload.
 * @param {MapperState} state Mapper state to update for the pending control.
 */
function handleJoyConMapperSkip(state) {
  const { dom, textInput, autoSubmitCheckbox } = state;

  ensureStarted(state);
  syncToyInput({
    dom,
    textInput,
    autoSubmitCheckbox,
    payload: buildPayload('skip', state, {
      skippedControlKey: getSkippedControlKey(state.currentControl),
    }),
  });
  advanceToNextControl(state);
  render(state);
}

/**
 * Reset the mapper state to its initial baseline and re-render.
 * @param {MapperState} state Mapper state that should be rewound to the start.
 */
function handleJoyConMapperReset(state) {
  const { dom, textInput, autoSubmitCheckbox } = state;

  state.started = false;
  state.currentIndex = 0;
  state.currentControl = CONTROLS[0];
  state.previousSnapshot = toGamepadSnapshot(currentControllerSnapshot(state));
  state.hidPendingSnapshot = null;
  state.hidPendingSnapshotCount = 0;
  state.hidDevices = (state.hidDevices ?? []).filter(Boolean);
  syncToyInput({
    dom,
    textInput,
    autoSubmitCheckbox,
    payload: buildPayload('reset', state),
  });
  render(state);
}

/**
 * @param {DOMHelpers} dom
 *   DOM helper facade for UI creation and updates.
 * @param {HTMLElement} container
 *   Host element for the mapper control.
 * @param {HTMLInputElement} textInput
 *   Hidden toy input synchronized with mapper actions.
 * @returns {void}
 */
export function joyConMapperHandler(dom, container, textInput) {
  browserCore.hideAndDisable(textInput, dom);
  const disposers = /** @type {Array<() => void>} */ ([]);
  const form = createManagedFormShell({ dom, container, textInput, disposers });
  form.classList.add('joycon-mapper-form');
  injectStyles(dom, form);

  const hero = createElement(dom, 'div', { className: 'joycon-mapper-hero' });
  const status = createElement(dom, 'div', {
    className: 'joycon-mapper-status',
  });
  const dot = createElement(dom, 'span', { className: 'joycon-mapper-dot' });
  const statusText = createElement(dom, 'span', {
    text: 'Waiting for gamepad',
  });
  dom.appendChild(status, dot);
  dom.appendChild(status, statusText);

  const prompt = createElement(dom, 'div', {
    className: 'joycon-mapper-prompt',
    text: 'Connect a gamepad to begin',
  });
  const subprompt = createElement(dom, 'div', {
    className: 'joycon-mapper-subprompt',
    text: 'The mapper will resume as soon as the left Joy-Con appears.',
  });
  const actions = createElement(dom, 'div', {
    className: 'joycon-mapper-actions',
  });
  const startButton = /** @type {HTMLButtonElement} */ (
    createElement(dom, 'button', {
      className: 'primary',
      text: 'Start Mapping',
    })
  );
  const skipButton = /** @type {HTMLButtonElement} */ (
    createElement(dom, 'button', { text: 'Skip Current' })
  );
  const resetButton = /** @type {HTMLButtonElement} */ (
    createElement(dom, 'button', { text: 'Reset Mapping' })
  );
  appendChildren(dom, actions, [startButton, skipButton, resetButton]);

  const meta = createElement(dom, 'div', { className: 'joycon-mapper-meta' });
  const metaIndex = createElement(dom, 'div', { text: 'Index: -' });
  const metaId = createElement(dom, 'div', { text: 'ID: -' });
  dom.appendChild(meta, metaIndex);
  dom.appendChild(meta, metaId);

  const list = createElement(dom, 'div', { className: 'joycon-mapper-list' });
  appendChildren(dom, hero, [status, prompt, subprompt, actions, meta, list]);
  dom.appendChild(form, hero);

  const state = /** @type {MapperState} */ ({
    dom,
    textInput,
    autoSubmitCheckbox: getAutoSubmitCheckbox(container, dom),
    started: false,
    currentIndex: 0,
    currentControl: /** @type {MapperControl} */ (CONTROLS[0]),
    previousSnapshot: null,
    hidSnapshot: null,
    hidPendingSnapshot: null,
    hidPendingSnapshotCount: 0,
    hidDevices: [],
    disposers,
    stored: readStoredMapperState(dom),
    list,
    prompt,
    subprompt,
    dot,
    statusText,
    metaIndex,
    metaId,
  });
  initializeJoyConMapperRuntime(
    { dom, textInput, form },
    { disposers, state },
    { startButton, skipButton, resetButton }
  );
}

/**
 * Wire the Joy-Con mapper runtime once the shell DOM exists.
 * @param {{dom: DOMHelpers, textInput: HTMLInputElement, form: HTMLElement & {_dispose?: () => void}}} elements Mapper DOM elements.
 * @param {{disposers: Array<() => void>, state: MapperState}} lifecycle Mapper state and cleanup ownership.
 * @param {{startButton: HTMLButtonElement, skipButton: HTMLButtonElement, resetButton: HTMLButtonElement}} controls Mapper action buttons.
 * @returns {void}
 *   Completes the runtime setup.
 */
function initializeJoyConMapperRuntime(elements, lifecycle, controls) {
  const dom = elements.dom;
  const textInput = elements.textInput;
  const form = elements.form;
  const disposers = lifecycle.disposers;
  const state = lifecycle.state;
  const startButton = controls.startButton;
  const skipButton = controls.skipButton;
  const resetButton = controls.resetButton;
  state.previousSnapshot = toGamepadSnapshot(currentControllerSnapshot(state));
  initializeWebHidCapture(state, disposers);

  registerClick({
    dom,
    element: startButton,
    handler: () => handleJoyConMapperStart(state),
    disposers,
  });

  registerClick({
    dom,
    element: skipButton,
    handler: () => handleJoyConMapperSkip(state),
    disposers,
  });

  registerClick({
    dom,
    element: resetButton,
    handler: () => handleJoyConMapperReset(state),
    disposers,
  });

  startJoyConCaptureLoop(state, disposers);
  form._dispose = () => disposeAll(disposers);

  render(state);
  queueJoyConInitialSync(dom, textInput, state);
}
