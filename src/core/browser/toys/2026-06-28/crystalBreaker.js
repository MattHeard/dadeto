import {
  createBackgroundShape,
  createRectShape,
  runToy,
} from '../toyPersistence.js';
import { normalizePositiveInteger } from '../../common.js';

/**
 * Get a Crystal Breaker backdrop color.
 * @param {boolean} isHud Background selector.
 * @returns {string} Background fill color.
 */
function getCrystalBackdropFill(isHud) {
  if (isHud) {
    return '#0f172a';
  }
  return '#08111f';
}

const STORAGE_KEY = 'CRYS1';
const DEFAULT_WIDTH = 360;
const DEFAULT_HEIGHT = 240;
const DEFAULT_PADDLE_WIDTH = 48;
const DEFAULT_PADDLE_HEIGHT = 6;
const DEFAULT_PADDLE_SPEED = 4;
const DEFAULT_ORB_RADIUS = 4;
const DEFAULT_ORB_SPEED_X = 1.6;
const DEFAULT_ORB_SPEED_Y = -2.4;
const DEFAULT_LIVES = 3;
const HUD_HEIGHT = 24;

/** @typedef {Record<string, unknown>} CrystalInput */
/** @typedef {{ moveLeft: boolean, moveRight: boolean, launchPressed: boolean, pausePressed: boolean, resetPressed: boolean }} CrystalActions */
/** @typedef {{ keyboard: Record<string, boolean>, gamepad: { buttons: boolean[], axes: number[] }, actions: CrystalActions, previousActions: CrystalActions }} CrystalInputState */
/** @typedef {{ x: number, y: number, width: number, height: number, speed: number }} CrystalPaddle */
/** @typedef {{ x: number, y: number, vx: number, vy: number, radius: number, stuckToPaddle: boolean }} CrystalOrb */
/** @typedef {{ id: string, x: number, y: number, width: number, height: number, hp: number, maxHp: number, fracture: number, state: 'whole' | 'fractured' | 'shattered' }} CrystalBrick */
/** @typedef {{ version: 1, width: number, height: number, frame: number, status: 'ready' | 'running' | 'paused' | 'won' | 'lost', score: number, lives: number, combo: number, input: CrystalInputState, paddle: CrystalPaddle, orb: CrystalOrb, crystals: CrystalBrick[] }} CrystalState */
/** @typedef {{ width?: number, height?: number, lives?: number }} CrystalSeedFallback */

/**
 * @param {unknown} value Candidate record.
 * @returns {value is Record<string, unknown>} Whether the value is a record.
 */
function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Runs the crystal breaker toy.
 * @param {string} input - input value
 * @param {{ get?: (name: string) => unknown }} env - env value
 * @returns {string} - result
 */
export function crystalBreaker(input, env) {
  return runToy(input, env, {
    storageKey: STORAGE_KEY,
    normalizeState,
    buildNextState,
    toCanvasPayload: state => JSON.stringify(toCanvasPayload(state)),
  });
}

/**
 * Builds the next persisted state.
 * @param {CrystalState|null} persisted - persisted value
 * @param {CrystalInput|null} input - input value
 * @returns {CrystalState} - result
 */
function buildNextState(persisted, input) {
  const seed = createSeedState(input ?? {}, persisted);
  const base = persisted || seed;
  const shouldReset = input?.reset === true || !persisted;
  const merged = buildMergedState(shouldReset, base, seed);
  const inputState = updateInputState(base.input, input ?? {});
  if (resetPressed(inputState)) {
    const resetState = createSeedState(input, buildResetFallback(persisted));
    resetState.input = inputState;
    return resetState;
  }
  const next = { ...merged, input: inputState, frame: base.frame + 1 };
  applyGameplayInput(next, inputState);
  if (next.status === 'running') {
    stepSimulation(next);
  }
  return next;
}

/**
 * Builds the merged state for the current step.
 * @param {boolean} shouldReset - shouldReset value
 * @param {CrystalState} base - base value
 * @param {CrystalState} seed - seed value
 * @returns {CrystalState} - result
 */
function buildMergedState(shouldReset, base, seed) {
  if (shouldReset) {
    return seed;
  }
  return mergeSeedAndState(base, seed);
}

/**
 * Builds the fallback values for a reset.
 * @param {CrystalState|null} persisted - persisted value
 * @returns {CrystalSeedFallback|undefined} - result
 */
function buildResetFallback(persisted) {
  if (!persisted) {
    return undefined;
  }
  return {
    width: persisted.width,
    height: persisted.height,
    lives: persisted.lives,
  };
}

/**
 * Merges a fresh seed into an existing state.
 * @param {CrystalState} base - base value
 * @param {CrystalState} seed - seed value
 * @returns {CrystalState} - result
 */
function mergeSeedAndState(base, seed) {
  return {
    ...base,
    width: seed.width,
    height: seed.height,
    paddle: {
      ...base.paddle,
      y: Math.max(0, seed.height - 18 - base.paddle.height),
    },
    orb: { ...base.orb, radius: DEFAULT_ORB_RADIUS },
    crystals: base.crystals.filter(crystal => crystal.state !== 'shattered'),
  };
}

/**
 * Creates a seeded game state from input and fallback values.
 * @param {CrystalInput|null} input - input value
 * @param {CrystalSeedFallback|null|undefined} fallback - fallback value
 * @returns {CrystalState} - result
 */
function createSeedState(input, fallback) {
  const values = input ?? {};
  const width = normalizeSeedWidth(values, fallback);
  const height = normalizeSeedHeight(values, fallback);
  const paddleWidth = normalizeSeedPaddleWidth(values);
  const paddleHeight = normalizeSeedPaddleHeight(values);
  const paddleSpeed = normalizeSeedPaddleSpeed(values);
  const orbRadius = normalizeSeedOrbRadius(values);
  const layoutSeed = normalizeSeedLayoutSeed(values);
  return {
    version: 1,
    width,
    height,
    frame: 0,
    status: 'ready',
    score: 0,
    lives: normalizeSeedLives(values, fallback),
    combo: 0,
    input: createInitialInputState(),
    paddle: {
      x: Math.round((width - paddleWidth) / 2),
      y: Math.max(0, height - 18 - paddleHeight),
      width: paddleWidth,
      height: paddleHeight,
      speed: paddleSpeed,
    },
    orb: {
      x: Math.round(width / 2),
      y: Math.max(0, height - 19 - orbRadius),
      vx: DEFAULT_ORB_SPEED_X,
      vy: DEFAULT_ORB_SPEED_Y,
      radius: orbRadius,
      stuckToPaddle: true,
    },
    crystals: normalizeCrystals(width, height, layoutSeed),
  };
}

/**
 * Normalize seed width.
 * @param {CrystalInput|null} input - input value
 * @param {CrystalSeedFallback|null|undefined} fallback - fallback value
 * @returns {number} - result
 */
function normalizeSeedWidth(input, fallback) {
  return normalizePositiveInteger(
    input?.width,
    fallback?.width ?? DEFAULT_WIDTH
  );
}

/**
 * Normalize seed height.
 * @param {CrystalInput|null} input - input value
 * @param {CrystalSeedFallback|null|undefined} fallback - fallback value
 * @returns {number} - result
 */
function normalizeSeedHeight(input, fallback) {
  return normalizePositiveInteger(
    input?.height,
    fallback?.height ?? DEFAULT_HEIGHT
  );
}

/**
 * Normalize seed lives.
 * @param {CrystalInput|null} input - input value
 * @param {CrystalSeedFallback|null|undefined} fallback - fallback value
 * @returns {number} - result
 */
function normalizeSeedLives(input, fallback) {
  return normalizePositiveInteger(
    input?.lives,
    fallback?.lives ?? DEFAULT_LIVES
  );
}

/**
 * Normalize seed paddle width.
 * @param {CrystalInput|null} input - input value
 * @returns {number} - result
 */
function normalizeSeedPaddleWidth(input) {
  return normalizePositiveInteger(input?.paddleWidth, DEFAULT_PADDLE_WIDTH);
}

/**
 * Normalize seed paddle height.
 * @param {CrystalInput} input - input value
 * @returns {number} - result
 */
function normalizeSeedPaddleHeight(input) {
  return normalizePositiveInteger(input?.paddleHeight, DEFAULT_PADDLE_HEIGHT);
}

/**
 * Normalize seed paddle speed.
 * @param {CrystalInput} input - input value
 * @returns {number} - result
 */
function normalizeSeedPaddleSpeed(input) {
  return normalizePositiveInteger(input?.paddleSpeed, DEFAULT_PADDLE_SPEED);
}

/**
 * Normalize seed orb radius.
 * @param {CrystalInput} input - input value
 * @returns {number} - result
 */
function normalizeSeedOrbRadius(input) {
  return normalizePositiveInteger(input?.orbRadius, DEFAULT_ORB_RADIUS);
}

/**
 * Normalize seed layout seed.
 * @param {CrystalInput} input - input value
 * @returns {number} - result
 */
function normalizeSeedLayoutSeed(input) {
  return normalizePositiveInteger(input?.layoutSeed, 1);
}

/**
 * Creates the default input state.
 * @returns {CrystalInputState} - result
 */
function createInitialInputState() {
  return {
    keyboard: {},
    gamepad: { buttons: [], axes: [] },
    actions: createActionFlags(),
    previousActions: createActionFlags(),
  };
}

/**
 * Creates a HUD text shape.
 * @param {number} x - x value
 * @param {string} text - text value
 * @returns {{type:'text',x:number,y:number,text:string,fill:string,font:string,align:'left',baseline:'alphabetic'}} HUD text payload.
 */
function createHudTextShape(x, text) {
  return {
    type: 'text',
    x,
    y: 16,
    text,
    fill: '#dbeafe',
    font: '11px monospace',
    align: 'left',
    baseline: 'alphabetic',
  };
}

/**
 * Normalizes persisted state.
 * @param {unknown} value - value value
 * @returns {CrystalState|null} - result
 */
function normalizeState(value) {
  if (!isRecord(value) || value.version !== 1) return null;
  const candidate = value;
  return {
    version: 1,
    width: normalizePositiveInteger(candidate.width, DEFAULT_WIDTH),
    height: normalizePositiveInteger(candidate.height, DEFAULT_HEIGHT),
    frame: normalizePositiveInteger(candidate.frame, 0),
    status: normalizeStatus(candidate.status),
    score: normalizePositiveInteger(candidate.score, 0),
    lives: normalizePositiveInteger(candidate.lives, DEFAULT_LIVES),
    combo: normalizePositiveInteger(candidate.combo, 0),
    input: normalizeInputState(candidate.input),
    paddle: normalizePaddle(candidate.paddle),
    orb: normalizeOrb(candidate.orb),
    crystals: normalizeCrystalsFromState(candidate.crystals),
  };
}

/**
 * Normalizes the input state payload.
 * @param {unknown} value - value value
 * @returns {CrystalInputState} - result
 */
function normalizeInputState(value) {
  const gamepad = normalizeGamepadState(
    isRecord(value) ? value.gamepad : undefined
  );
  return {
    keyboard: normalizeBooleanRecord(
      isRecord(value) ? value.keyboard : undefined
    ),
    gamepad,
    actions: normalizeActions(isRecord(value) ? value.actions : undefined),
    previousActions: normalizeActions(
      isRecord(value) ? value.previousActions : undefined
    ),
  };
}

/**
 * Normalizes gamepad values.
 * @param {unknown} value - value value
 * @returns {{ buttons: boolean[], axes: number[] }} - result
 */
function normalizeGamepadState(value) {
  return {
    buttons: normalizeGamepadButtons(
      isRecord(value) ? value.buttons : undefined
    ),
    axes: normalizeGamepadAxes(isRecord(value) ? value.axes : undefined),
  };
}

/**
 * Normalize gamepad buttons.
 * @param {unknown} value - value value
 * @returns {Array<boolean>} - result
 */
function normalizeGamepadButtons(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map(next => next === true);
}

/**
 * Normalize gamepad axes.
 * @param {unknown} value - value value
 * @returns {Array<number>} - result
 */
function normalizeGamepadAxes(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map(next => Number(next) || 0);
}

/**
 * Normalizes a record of boolean-like values.
 * @param {unknown} value - value value
 * @returns {Record<string, boolean>} - result
 */
function normalizeBooleanRecord(value) {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).map(([key, next]) => [key, next === true])
  );
}

/**
 * Normalizes action flags.
 * @param {unknown} value - value value
 * @returns {CrystalActions} - result
 */
function normalizeActions(value) {
  if (!isRecord(value)) {
    return createActionFlags();
  }

  return {
    moveLeft: value.moveLeft === true,
    moveRight: value.moveRight === true,
    launchPressed: value.launchPressed === true,
    pausePressed: value.pausePressed === true,
    resetPressed: value.resetPressed === true,
  };
}

/**
 * Creates a blank action flag set.
 * @returns {CrystalActions} - result
 */
function createActionFlags() {
  return {
    moveLeft: false,
    moveRight: false,
    launchPressed: false,
    pausePressed: false,
    resetPressed: false,
  };
}

/**
 * Returns whether reset was pressed on this frame.
 * @param {CrystalInputState} inputState - inputState value
 * @returns {boolean} - result
 */
function resetPressed(inputState) {
  return (
    inputState.actions.resetPressed && !inputState.previousActions.resetPressed
  );
}

/**
 * Normalizes the paddle state.
 * @param {unknown} value - value value
 * @returns {CrystalPaddle} - result
 */
function normalizePaddle(value) {
  if (!isRecord(value)) {
    return {
      x: 156,
      y: 220,
      width: DEFAULT_PADDLE_WIDTH,
      height: DEFAULT_PADDLE_HEIGHT,
      speed: DEFAULT_PADDLE_SPEED,
    };
  }
  return {
    x: normalizePositiveInteger(value.x, 156),
    y: normalizePositiveInteger(value.y, 220),
    width: normalizePositiveInteger(value.width, DEFAULT_PADDLE_WIDTH),
    height: normalizePositiveInteger(value.height, DEFAULT_PADDLE_HEIGHT),
    speed: normalizePositiveInteger(value.speed, DEFAULT_PADDLE_SPEED),
  };
}

/**
 * Normalizes the orb state.
 * @param {unknown} value - value value
 * @returns {CrystalOrb} - result
 */
function normalizeOrb(value) {
  if (!isRecord(value)) {
    return {
      x: 180,
      y: 200,
      vx: DEFAULT_ORB_SPEED_X,
      vy: DEFAULT_ORB_SPEED_Y,
      radius: DEFAULT_ORB_RADIUS,
      stuckToPaddle: true,
    };
  }
  return {
    x: Number(value.x) || 180,
    y: Number(value.y) || 200,
    vx: Number(value.vx) || DEFAULT_ORB_SPEED_X,
    vy: Number(value.vy) || DEFAULT_ORB_SPEED_Y,
    radius: normalizePositiveInteger(value.radius, DEFAULT_ORB_RADIUS),
    stuckToPaddle: value.stuckToPaddle === true,
  };
}

/**
 * Generates the crystal layout.
 * @param {number} width - width value
 * @param {number} height - height value
 * @param {number} layoutSeed - layoutSeed value
 * @returns {CrystalBrick[]} - result
 */
function normalizeCrystals(width, height, layoutSeed) {
  const top = 40;
  const left = 28 + (layoutSeed % 3) * 4;
  const cols = 5;
  const rows = 3;
  /** @type {CrystalBrick[]} */
  const result = [];
  let id = 1;
  for (const row of Array.from({ length: rows }, (_, index) => index)) {
    for (const col of Array.from({ length: cols }, (_, index) => index)) {
      const hp = getCrystalHp(row);
      result.push({
        id: `crystal-${id++}`,
        x: left + col * 58 + getCrystalRowOffset(row),
        y: top + row * 28,
        width: 24,
        height: 14,
        hp,
        maxHp: hp,
        fracture: 0,
        state: 'whole',
      });
    }
  }
  return result;
}

/**
 * Get the hit points for a crystal row.
 * @param {number} row - row value
 * @returns {number} - result
 */
function getCrystalHp(row) {
  if (row === 0) {
    return 2;
  }
  return 1;
}

/**
 * Get the horizontal offset for a crystal row.
 * @param {number} row - row value
 * @returns {number} - result
 */
function getCrystalRowOffset(row) {
  if (row % 2 === 0) {
    return 0;
  }
  return 10;
}

/**
 * Normalizes persisted crystals.
 * @param {unknown} value - value value
 * @returns {CrystalBrick[]} - result
 */
function normalizeCrystalsFromState(value) {
  if (!Array.isArray(value))
    return normalizeCrystals(DEFAULT_WIDTH, DEFAULT_HEIGHT, 1);
  return value.map(normalizeCrystalFromState);
}

/**
 * Normalize a persisted crystal entry.
 * @param {unknown} crystal - crystal value
 * @param {number} index - index value
 * @returns {CrystalBrick} - result
 */
function normalizeCrystalFromState(crystal, index) {
  const record = isRecord(crystal) ? crystal : {};
  return {
    ...normalizeCrystalPositionAndSize(record, index),
    ...normalizeCrystalStats(record),
    state: normalizeCrystalState(record.state),
  };
}

/**
 * Normalize crystal position and size.
 * @param {unknown} crystal - crystal value
 * @param {number} index - index value
 * @returns {Pick<CrystalBrick, 'id' | 'x' | 'y' | 'width' | 'height'>} - result
 */
function normalizeCrystalPositionAndSize(crystal, index) {
  const record = isRecord(crystal) ? crystal : {};
  return {
    id: getCrystalId(record.id, index),
    x: Number(record.x) || 0,
    y: Number(record.y) || 0,
    width: normalizePositiveInteger(record.width, 24),
    height: normalizePositiveInteger(record.height, 14),
  };
}

/**
 * Normalize crystal stats.
 * @param {unknown} crystal - crystal value
 * @returns {Pick<CrystalBrick, 'hp' | 'maxHp' | 'fracture'>} - result
 */
function normalizeCrystalStats(crystal) {
  const record = isRecord(crystal) ? crystal : {};
  return {
    hp: normalizePositiveInteger(record.hp, 1),
    maxHp: normalizePositiveInteger(record.maxHp, 1),
    fracture: normalizePositiveInteger(record.fracture, 0),
  };
}

/**
 * Get a crystal id.
 * @param {unknown} value - value value
 * @param {number} index - index value
 * @returns {string} - result
 */
function getCrystalId(value, index) {
  if (typeof value === 'string') {
    return value;
  }
  return `crystal-${index + 1}`;
}

/**
 * Normalize a crystal state.
 * @param {unknown} value - value value
 * @returns {CrystalBrick['state']} - result
 */
function normalizeCrystalState(value) {
  switch (value) {
    case 'fractured':
    case 'shattered':
      return value;
    default:
      return 'whole';
  }
}

/**
 * Normalize the incoming input event into keyboard and action state.
 * @param {CrystalInput} input - input value
 * @param {CrystalInputState} previous - previous value
 * @returns {{ keyboard: Record<string, boolean>, actions: CrystalActions }} - result
 */
function parseActions(input, previous) {
  const normalizedKey = normalizeKeyName(input.key);
  const keyboard = buildNextKeyboardState(
    input,
    previous.keyboard,
    normalizedKey
  );
  return {
    keyboard,
    actions: buildActionState(input, keyboard, normalizedKey),
  };
}

/**
 * Build the next keyboard state from an input event.
 * @param {CrystalInput} input - input value
 * @param {Record<string, boolean>} previousKeyboard - previous keyboard value
 * @param {string} normalizedKey - normalized key value
 * @returns {Record<string, boolean>} - result
 */
function buildNextKeyboardState(input, previousKeyboard, normalizedKey) {
  let keys = null;
  if (input.type === 'keydown') {
    keys = { [normalizedKey]: true };
  } else if (input.type === 'keyup') {
    keys = { [normalizedKey]: false };
  }
  return { ...previousKeyboard, ...(keys || {}) };
}

/**
 * Build the next action state from keyboard state.
 * @param {CrystalInput} input - input value
 * @param {Record<string, boolean>} keyboard - keyboard value
 * @param {string} normalizedKey - normalized key value
 * @returns {CrystalActions} - result
 */
function buildActionState(input, keyboard, normalizedKey) {
  return {
    moveLeft: isMoveLeftPressed(keyboard),
    moveRight: isMoveRightPressed(keyboard),
    launchPressed:
      input.type === 'keydown' &&
      (normalizedKey === 'space' || normalizedKey === ' '),
    pausePressed: input.type === 'keydown' && normalizedKey === 'p',
    resetPressed: input.type === 'keydown' && normalizedKey === 'r',
  };
}

/**
 * Check whether left movement is pressed.
 * @param {Record<string, boolean>} keyboard Keyboard state.
 * @returns {boolean} Whether left movement is pressed.
 */
function isMoveLeftPressed(keyboard) {
  return (
    keyboard.arrowleft === true || keyboard.a === true || keyboard.left === true
  );
}

/**
 * Check whether right movement is pressed.
 * @param {Record<string, boolean>} keyboard Keyboard state.
 * @returns {boolean} Whether right movement is pressed.
 */
function isMoveRightPressed(keyboard) {
  return (
    keyboard.arrowright === true ||
    keyboard.d === true ||
    keyboard.right === true
  );
}

/**
 * Updates the input state from the latest event.
 * @param {CrystalInputState} previous - previous value
 * @param {CrystalInput} input - input value
 * @returns {CrystalInputState} - result
 */
function updateInputState(previous, input) {
  const nextActions = parseActions(input, previous);
  return {
    ...previous,
    keyboard: nextActions.keyboard,
    actions: nextActions.actions,
    previousActions: previous.actions,
  };
}

/**
 * Parses keyboard and action state from an event.
 * @param {CrystalInput} input - input value
 * @param {CrystalInputState} previous - previous value
 * @returns {Record<string, unknown>} - result
 */
/**
 * Normalizes a keyboard key name.
 * @param {unknown} key - key value
 * @returns {string} - result
 */
function normalizeKeyName(key) {
  const value = String(key || '').toLowerCase();
  if (value === ' ') return 'space';
  return value;
}

/**
 * Applies player input to the current state.
 * @param {CrystalState} state - state value
 * @param {CrystalInputState} inputState - inputState value
 * @returns {void} - result
 */
function applyGameplayInput(state, inputState) {
  applyPauseInput(state, inputState);
  applyLaunchInput(state, inputState);
  applyPaddleMotion(state, inputState);
  if (state.orb.stuckToPaddle) {
    stickOrbToPaddle(state);
  }
}

/**
 * Apply pause input transitions.
 * @param {CrystalState} state - state value
 * @param {CrystalInputState} inputState - inputState value
 */
function applyPauseInput(state, inputState) {
  if (
    !inputState.actions.pausePressed ||
    inputState.previousActions.pausePressed
  ) {
    return;
  }
  if (state.status === 'running') {
    state.status = 'paused';
    return;
  }
  if (state.status === 'paused' || state.status === 'ready') {
    state.status = 'running';
  }
}

/**
 * Apply launch input transitions.
 * @param {CrystalState} state - state value
 * @param {CrystalInputState} inputState - inputState value
 */
function applyLaunchInput(state, inputState) {
  if (
    !inputState.actions.launchPressed ||
    inputState.previousActions.launchPressed ||
    !state.orb.stuckToPaddle
  ) {
    return;
  }
  state.status = 'running';
  state.orb.stuckToPaddle = false;
  state.orb.vx = DEFAULT_ORB_SPEED_X;
  state.orb.vy = DEFAULT_ORB_SPEED_Y;
}

/**
 * Apply horizontal paddle motion.
 * @param {CrystalState} state - state value
 * @param {CrystalInputState} inputState - inputState value
 */
function applyPaddleMotion(state, inputState) {
  if (inputState.actions.moveLeft) {
    state.paddle.x -= state.paddle.speed;
  }
  if (inputState.actions.moveRight) {
    state.paddle.x += state.paddle.speed;
  }
  state.paddle.x = Math.max(
    0,
    Math.min(state.width - state.paddle.width, state.paddle.x)
  );
}

/**
 * Stick the orb to the paddle.
 * @param {CrystalState} state Current state.
 */
function stickOrbToPaddle(state) {
  state.orb.x = state.paddle.x + Math.round(state.paddle.width / 2);
  state.orb.y = state.paddle.y - state.orb.radius - 1;
}

/**
 * Advances the simulation by one frame.
 * @param {CrystalState} state - state value
 * @returns {void} - result
 */
function stepSimulation(state) {
  advanceOrb(state);
  resolveOrbWalls(state);
  resolveOrbPaddle(state);
  resolveOrbCrystals(state);
  resolveOrbLoss(state);
  if (state.crystals.every(isCrystalShattered)) {
    state.status = 'won';
  }
}

/**
 * Advance the orb position.
 * @param {CrystalState} state - state value
 */
function advanceOrb(state) {
  state.orb.x += state.orb.vx;
  state.orb.y += state.orb.vy;
}

/**
 * Resolve orb wall collisions.
 * @param {CrystalState} state - state value
 */
function resolveOrbWalls(state) {
  if (
    state.orb.x - state.orb.radius <= 0 ||
    state.orb.x + state.orb.radius >= state.width
  ) {
    state.orb.vx = -state.orb.vx;
  }
  if (state.orb.y - state.orb.radius <= HUD_HEIGHT) {
    state.orb.vy = Math.abs(state.orb.vy);
  }
}

/**
 * Resolve orb paddle collisions.
 * @param {CrystalState} state - state value
 */
function resolveOrbPaddle(state) {
  if (!orbHitsPaddle(state.orb, state.paddle)) {
    return;
  }
  state.orb.vy = -Math.abs(state.orb.vy);
  state.orb.vx += calculatePaddleBounce(state);
  state.combo = 0;
}

/**
 * Calculate the paddle bounce adjustment.
 * @param {CrystalState} state - state value
 * @returns {number} - result
 */
function calculatePaddleBounce(state) {
  return (state.orb.x - (state.paddle.x + state.paddle.width / 2)) / 18;
}

/**
 * Resolve orb crystal collisions.
 * @param {CrystalState} state - state value
 */
function resolveOrbCrystals(state) {
  for (const crystal of state.crystals) {
    if (crystal.state === 'shattered' || !orbHitsCrystal(state.orb, crystal)) {
      continue;
    }
    crystal.hp = Math.max(0, crystal.hp - 1);
    crystal.fracture += 1;
    if (crystal.hp <= 0) {
      crystal.state = 'shattered';
      state.score += 10;
    } else if (crystal.hp < crystal.maxHp) {
      crystal.state = 'fractured';
      state.score += 1;
    } else {
      crystal.state = 'whole';
      state.score += 1;
    }
    state.combo += 1;
    state.orb.vy = -state.orb.vy;
    break;
  }
}

/**
 * Resolve orb loss.
 * @param {CrystalState} state - state value
 */
function resolveOrbLoss(state) {
  if (state.orb.y - state.orb.radius > state.height) {
    resetOrbAfterLoss(state);
  }
}

/**
 * Check whether a crystal is shattered.
 * @param {CrystalBrick} crystal - crystal value
 * @returns {boolean} - result
 */
function isCrystalShattered(crystal) {
  return crystal.state === 'shattered';
}

/**
 * Checks whether the orb overlaps the paddle.
 * @param {CrystalOrb} orb - orb value
 * @param {CrystalPaddle} paddle - paddle value
 * @returns {boolean} - result
 */
function orbHitsPaddle(orb, paddle) {
  return (
    orb.y + orb.radius >= paddle.y &&
    orb.y - orb.radius <= paddle.y + paddle.height &&
    orb.x >= paddle.x &&
    orb.x <= paddle.x + paddle.width &&
    orb.vy > 0
  );
}

/**
 * Checks whether the orb overlaps a crystal.
 * @param {CrystalOrb} orb - orb value
 * @param {CrystalBrick} crystal - crystal value
 * @returns {boolean} - result
 */
function orbHitsCrystal(orb, crystal) {
  return (
    orb.x + orb.radius >= crystal.x &&
    orb.x - orb.radius <= crystal.x + crystal.width &&
    orb.y + orb.radius >= crystal.y &&
    orb.y - orb.radius <= crystal.y + crystal.height
  );
}

/**
 * Converts game state into canvas payload data.
 * @param {CrystalState} state - state value
 * @returns {Record<string, unknown>} - result
 */
function toCanvasPayload(state) {
  const activeCrystals = state.crystals.filter(
    crystal => crystal.state !== 'shattered'
  );
  return {
    width: state.width,
    height: state.height,
    shapes: [
      createBackgroundShape(
        state.width,
        state.height,
        getCrystalBackdropFill(false)
      ),
      createBackgroundShape(
        state.width,
        HUD_HEIGHT,
        getCrystalBackdropFill(true)
      ),
      createHudTextShape(8, `Score ${state.score}`),
      createHudTextShape(88, `Lives ${state.lives}`),
      createHudTextShape(160, `Crystals ${activeCrystals.length}`),
      createHudTextShape(250, `Status ${state.status.toUpperCase()}`),
      ...activeCrystals.map(crystal => ({
        type: 'rect',
        x: crystal.x,
        y: crystal.y,
        width: crystal.width,
        height: crystal.height,
        fill: getCrystalFill(crystal.state),
      })),
      {
        type: 'rect',
        x: state.paddle.x,
        y: state.paddle.y,
        width: state.paddle.width,
        height: state.paddle.height,
        fill: '#f59e0b',
      },
      {
        type: 'circle',
        x: state.orb.x,
        y: state.orb.y,
        radius: state.orb.radius,
        fill: '#f8fafc',
      },
    ],
  };
}

/**
 * Normalizes the persisted status string.
 * @param {unknown} value - value value
 * @returns {CrystalState['status']} - result
 */
function normalizeStatus(value) {
  switch (value) {
    case 'running':
    case 'paused':
    case 'won':
    case 'lost':
      return value;
    default:
      return 'ready';
  }
}

/**
 * Returns the crystal fill color for a state.
 * @param {string} state - state value
 * @returns {string} - result
 */
export function getCrystalFill(state) {
  return (
    {
      fractured: '#8dd3ff',
      shattered: '#4f46e5',
      whole: '#5eead4',
    }[state] ?? '#5eead4'
  );
}

/**
 * Resets the orb after a missed shot.
 * @param {CrystalState} state - state value
 */
export function resetOrbAfterLoss(state) {
  state.lives = Math.max(0, state.lives - 1);
  state.combo = 0;
  state.status = getLossStatus(state.lives);
  state.orb.stuckToPaddle = true;
  state.orb.vx = DEFAULT_ORB_SPEED_X;
  state.orb.vy = DEFAULT_ORB_SPEED_Y;
  state.orb.x = Math.round(state.paddle.x + state.paddle.width / 2);
  state.orb.y = state.paddle.y - state.orb.radius - 1;
}

/**
 * Get the status after a loss.
 * @param {number} lives - lives value
 * @returns {CrystalState['status']} - result
 */
function getLossStatus(lives) {
  if (lives === 0) {
    return 'lost';
  }
  return 'ready';
}

export const crystalBreakerTestOnly = {
  getCrystalBackdropFill,
  buildNextState,
  buildMergedState,
  buildResetFallback,
  mergeSeedAndState,
  createSeedState,
  normalizeSeedWidth,
  normalizeSeedHeight,
  normalizeSeedLives,
  normalizeSeedPaddleWidth,
  normalizeSeedPaddleHeight,
  normalizeSeedPaddleSpeed,
  normalizeSeedOrbRadius,
  normalizeSeedLayoutSeed,
  createInitialInputState,
  createHudTextShape,
  normalizeState,
  normalizeInputState,
  normalizeGamepadState,
  normalizeGamepadButtons,
  normalizeGamepadAxes,
  normalizeBooleanRecord,
  normalizeActions,
  createActionFlags,
  resetPressed,
  normalizePaddle,
  normalizeOrb,
  normalizeCrystals,
  getCrystalHp,
  getCrystalRowOffset,
  normalizeCrystalsFromState,
  normalizeCrystalFromState,
  normalizeCrystalPositionAndSize,
  normalizeCrystalStats,
  getCrystalId,
  normalizeCrystalState,
  parseActions,
  buildNextKeyboardState,
  buildActionState,
  isMoveLeftPressed,
  isMoveRightPressed,
  updateInputState,
  normalizeKeyName,
  applyGameplayInput,
  applyPauseInput,
  applyLaunchInput,
  applyPaddleMotion,
  stickOrbToPaddle,
  stepSimulation,
  advanceOrb,
  resolveOrbWalls,
  resolveOrbPaddle,
  calculatePaddleBounce,
  resolveOrbCrystals,
  resolveOrbLoss,
  isCrystalShattered,
  orbHitsPaddle,
  orbHitsCrystal,
  toCanvasPayload,
  normalizeStatus,
  getCrystalFill,
  resetOrbAfterLoss,
  getLossStatus,
};
