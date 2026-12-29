import type { AllowEffects } from './allow-effects.js';
import {
  adaptAllowEffectsBag,
  requireAllowEffects,
} from '../src/adapters/allow-effects.js';

declare const permission: AllowEffects;

const effectful = requireAllowEffects(
  (url: string, init?: { method: string }, ...headers: string[]) =>
    Promise.resolve({ url, init, headers })
);

const accepted: Promise<{
  url: string;
  init: { method: string } | undefined;
  headers: string[];
}> = effectful(permission, '/endpoint', undefined, 'x-one', 'x-two');
void accepted;

// @ts-expect-error A permission is required before raw callable arguments.
effectful('/endpoint');

// @ts-expect-error An ordinary object is not an AllowEffects capability.
effectful({}, '/endpoint');

function receiverCall(this: { readonly prefix: string }, suffix: string) {
  return `${this.prefix}${suffix}`;
}

const receiverEffect = requireAllowEffects(receiverCall);
const receiverResult: string = receiverEffect.call(
  { prefix: 'x' },
  permission,
  '!'
);
void receiverResult;

const storage = adaptAllowEffectsBag(
  {
    getItem: (key: string) => key,
    setItem: (key: string, value: string) => `${key}:${value}`,
    clear: () => undefined,
  },
  { getItem: 'query', setItem: 'effect' } as const
);
const stored: string = storage.getItem('id');
void stored;
const written: string = storage.setItem(permission, 'id', 'token');
void written;

// @ts-expect-error Query methods keep their original signature.
storage.getItem(permission, 'id');

// @ts-expect-error Effect methods require permission first.
storage.setItem('id', 'token');

// @ts-expect-error Unclassified raw methods are absent from the adapted surface.
storage.clear();

const nested = adaptAllowEffectsBag(
  {
    customers: {
      create(this: { readonly prefix: string }, id: string) {
        return `${this.prefix}${id}`;
      },
    },
  },
  { customers: { create: 'effect' } } as const
);
const nestedResult: string = nested.customers.create(permission, 'id');
void nestedResult;

// @ts-expect-error Nested effect methods also require permission.
nested.customers.create('id');

// @ts-expect-error Unknown raw methods cannot be selected.
adaptAllowEffectsBag({ save() {} }, { remove: 'effect' } as const);

// @ts-expect-error Classifications are explicitly limited to query/effect.
adaptAllowEffectsBag({ save() {} }, { save: 'command' } as const);

// Worktree commands and child subscriptions require the invocation capability.
declare const worktree: import('../src/core/scripts/run-stryker-worktree-core.js').WorktreeFilesystem;
const worktreeDirectory: Promise<string> = worktree.mkdtemp(
  permission,
  '/worktree-'
);
void worktreeDirectory;
// @ts-expect-error Filesystem commands cannot omit the invocation capability.
worktree.mkdtemp('/worktree-');
declare const launchWorktree: import('../src/core/scripts/run-stryker-worktree-core.js').WorktreeSpawn;
const childWorktree = launchWorktree(permission, 'node', [], {
  cwd: '.',
  env: {},
  stdio: 'inherit',
});
childWorktree.once(permission, 'exit', code => {
  const status: number | null = code;
  void status;
});
// @ts-expect-error Child event registration is an effect too.
childWorktree.once('exit', () => {});
// @ts-expect-error Launching a child requires the capability as the first argument.
launchWorktree('node', [], { cwd: '.', env: {}, stdio: 'inherit' });

// Package verification queries and diagnostics have explicit platform contracts.
declare const packageVerifier: ReturnType<
  typeof import('../src/core/local/cloud-function-package-closure.js').createCloudFunctionPackageVerifier
>;
declare const packageFilesystem: import('../src/core/local/cloud-function-package-closure.js').VerifierFilesystem;
packageVerifier.inspectCloudFunctionPackage('/package', packageFilesystem);
packageVerifier.main(permission, {
  rootDirectory: '/workspace',
  fileSystem: packageFilesystem,
});
// @ts-expect-error Inspection cannot fall back to an ambient filesystem.
packageVerifier.inspectCloudFunctionPackage('/package');
// @ts-expect-error Diagnostic-producing invocation requires its permission.
packageVerifier.main({
  rootDirectory: '/workspace',
  fileSystem: packageFilesystem,
});
// @ts-expect-error Runtime invocation cannot omit the explicit root and filesystem.
packageVerifier.main(permission);

// Storage keeps caller-supplied byte types without requiring the Node Buffer API.
import { createFakeStorageClass } from '../src/logic/core/local/gcp-simulator/fake-storage.js';
class ContractStorageBytes extends Uint8Array {
  decode(): string {
    return 'decoded';
  }
}
const ContractStorage = createFakeStorageClass({
  fileSystem: {
    mkdir: async () => undefined,
    writeFile: async () => undefined,
    stat: async () => ({}),
    readFile: async () => new ContractStorageBytes([1]),
  },
  paths: { join: (...parts) => parts.join('/'), dirname: value => value },
  toBytes: () => new ContractStorageBytes([1]),
  bindEffectBoundary: async handler => handler(permission),
});
const contractStorageFile = new ContractStorage({ rootDir: '/storage' })
  .bucket('bucket')
  .file('file');
contractStorageFile.download().then(values => {
  const decoded: string = values[0].decode();
  void decoded;
});
// @ts-expect-error Storage class composition cannot omit platform/effects dependencies.
createFakeStorageClass({});
// @ts-expect-error Storage clients require an explicit root.
new ContractStorage({});
declare const storagePorts: Parameters<typeof createFakeStorageClass>[0];
storagePorts.fileSystem.writeFile(permission, '/file', new Uint8Array([1]));
// @ts-expect-error Native write capabilities require the invocation permission.
storagePorts.fileSystem.writeFile('/file', new Uint8Array([1]));

// The lazy simulator entrypoint also requires permission for its startup adapter.
import { createSimulatorHandle } from '../src/logic/core/local/gcp-simulator/simulator-entrypoint.js';
declare const simulatorConstructor: Parameters<typeof createSimulatorHandle>[0];
simulatorConstructor(permission, {});
// @ts-expect-error Startup construction cannot omit its permission.
simulatorConstructor({});
// @ts-expect-error Ordinary objects are not startup effect capabilities.
simulatorConstructor({}, {});
// @ts-expect-error A scoped runtime boundary is required when composing startup.
createSimulatorHandle(simulatorConstructor, {});

// Build table source capabilities are required; no ambient filesystem defaults.
import { createStaticJsonlTable } from '../src/build/adapters/staticJsonlTable.js';
const portableTables = createStaticJsonlTable({
  fileSystem: { readFileSync: () => '{"score":1}' },
  paths: { resolve: (...parts) => parts.join('|'), isAbsolute: () => false },
  defaultDataRoot: 'catalog',
});
const portableTableHtml: string = portableTables.renderStaticJsonlTable({
  source: 'rows.jsonl',
  columns: ['score'],
});
void portableTableHtml;
// @ts-expect-error No implicit host filesystem or root.
createStaticJsonlTable();
// @ts-expect-error Every source capability and default root is required.
createStaticJsonlTable({ fileSystem: { readFileSync: () => '' } });

// Billing purchase UUID generation is an explicit permission-first capability.
import { createBillingRuntime } from '../src/core/cloud/billing/billing-runtime-core.js';
declare const purchaseIdProvider: Parameters<
  typeof createBillingRuntime
>[1]['randomUUID'];
const purchaseId: string = purchaseIdProvider(permission);
void purchaseId;
// @ts-expect-error Generating an ID requires the current request permission.
purchaseIdProvider();
// @ts-expect-error Plain objects cannot authorize ID generation.
purchaseIdProvider({});
// @ts-expect-error Core billing cannot silently supply a native UUID implementation.
createBillingRuntime({});
// @ts-expect-error Runtime configuration requires its UUID capability.
createBillingRuntime({}, { billingEnabled: false });
createBillingRuntime({}, { randomUUID: purchaseIdProvider });

// Simulator server constructor and logger are permission-first startup ports.
import { createSimulatorServer } from '../src/core/local/gcp-simulator/server.js';
declare const simulatorServerPorts: Parameters<
  ReturnType<typeof createSimulatorServer>['handle']
>[0];
simulatorServerPorts.createSimulator(permission, {});
simulatorServerPorts.log(permission, 'ready');
// @ts-expect-error Startup constructors require the boundary permission.
simulatorServerPorts.createSimulator({});
// @ts-expect-error Startup logging requires the boundary permission.
simulatorServerPorts.log('ready');
// @ts-expect-error Server composition has no implicit platform configuration.
createSimulatorServer();
// @ts-expect-error Server composition requires binary recognition and path operations too.
createSimulatorServer({ port: 0, publicDir: 'public' });

// All runner process and network operations require the invocation capability.
import { createLocalPlaywrightRunner } from '../src/core/local/gcp-simulator/playwright-runner.js';
declare const runnerPlatform: Parameters<typeof createLocalPlaywrightRunner>[0];
const runner = createLocalPlaywrightRunner(runnerPlatform);
runner.runLocalPlaywright(permission, { repoRoot: '/repo' });
// @ts-expect-error Core invocation cannot mint a permission implicitly.
runner.runLocalPlaywright({ repoRoot: '/repo' });
// @ts-expect-error Raw launch overrides belong to the native boundary only.
runner.runLocalPlaywright(permission, { spawnImpl: () => ({}) });
// @ts-expect-error No ambient platform fallback exists in core.
createLocalPlaywrightRunner();
declare const runnerChild: import('../src/core/local/gcp-simulator/playwright-runner.js').RunnerChild;
runnerChild.status(permission);
runnerChild.onceError(permission, () => {});
runnerChild.onceExit(permission, () => {});
runnerChild.offError(permission, () => {});
runnerChild.offExit(permission, () => {});
runnerChild.onStdout(permission, () => {});
runnerChild.onStderr(permission, () => {});
runnerChild.kill(permission, 'SIGTERM');
runnerPlatform.reservePort(permission);
// @ts-expect-error Status queries require the current permission.
runnerChild.status();
// @ts-expect-error Process subscriptions require the current permission.
runnerChild.onceError(() => {});
// @ts-expect-error Process listener removal requires the current permission.
runnerChild.offExit(() => {});
// @ts-expect-error Stream subscriptions require the current permission.
runnerChild.onStdout(() => {});
// @ts-expect-error Cleanup cannot omit its permission.
runnerChild.kill('SIGTERM');
// @ts-expect-error Port reservations require a permission.
runnerPlatform.reservePort();

declare const runnerChunk: import('../src/core/local/gcp-simulator/playwright-runner.js').RunnerChunk;
runnerPlatform.process.spawn(permission, 'node', [], {
  cwd: '/repo',
  env: {},
  stdio: 'inherit',
});
runnerPlatform.process.writeStdout(permission, runnerChunk);
runnerPlatform.process.writeStderr(permission, runnerChunk);
// @ts-expect-error Launches require the permission before command arguments.
runnerPlatform.process.spawn('node', [], {
  cwd: '/repo',
  env: {},
  stdio: 'inherit',
});
// @ts-expect-error Output writes require a permission too.
runnerPlatform.process.writeStdout(runnerChunk);
// @ts-expect-error Error output writes require a permission too.
runnerPlatform.process.writeStderr(runnerChunk);

// The concrete local adapters expose the same permission-first resource contracts.
import { createChildCapabilities } from '../src/local/gcp-simulator/child-process-adapter.js';
import { reserveWriterPort } from '../src/local/gcp-simulator/port-adapter.js';
import { runLocalPlaywright as runNativePlaywright } from '../src/local/gcp-simulator/playwright-runner.js';
declare const nativeRunnerChild: Parameters<typeof createChildCapabilities>[0];
createChildCapabilities(nativeRunnerChild).status(permission);
reserveWriterPort(permission);
// @ts-expect-error The native network adapter also requires its permission.
reserveWriterPort();
const nativeRunnerResult: Promise<
  import('../src/core/local/gcp-simulator/playwright-runner.js').RunnerResult
> = runNativePlaywright({ repoRoot: '/repo' });
void nativeRunnerResult;


// Simulator filesystem allocation and cleanup are explicit permission boundaries.
import { createSimulatorStorage } from '../src/logic/core/local/gcp-simulator/storage-lifecycle.js';
import { createLocalGcpSimulator as createCoreSimulator } from '../src/core/local/gcp-simulator/simulator.js';
import { createSimulatorPlatform } from '../src/local/gcp-simulator/simulator-platform.js';
declare const simulatorPlatform: import('../src/core/local/gcp-simulator/simulator.js').SimulatorPlatform;
const simulatorStorage = await createSimulatorStorage(permission, simulatorPlatform);
simulatorStorage.clear(permission);
// @ts-expect-error Core cleanup requires a fresh invocation permission.
simulatorStorage.clear();
// @ts-expect-error Allocation requires its permission before the platform.
createSimulatorStorage(simulatorPlatform);
createCoreSimulator(permission, simulatorPlatform);
// @ts-expect-error The simulator requires explicit platform capabilities.
createCoreSimulator(permission);
// @ts-expect-error The simulator also requires its startup permission.
createCoreSimulator(simulatorPlatform);
const concreteSimulatorPlatform = createSimulatorPlatform();
concreteSimulatorPlatform.createStorageRoot(permission);
concreteSimulatorPlatform.clearStorageRoot(permission, 'test-root');
// @ts-expect-error Native allocation requires a permission too.
concreteSimulatorPlatform.createStorageRoot();
// @ts-expect-error Native removal cannot receive only a root.
concreteSimulatorPlatform.clearStorageRoot('test-root');


// Simulator SDK callbacks bind one valid lifetime permission to the required UUID port.
import { createSimulatorRandomness } from '../src/logic/core/local/gcp-simulator/randomness.js';
declare const simulatorUuidProvider: import('../src/logic/core/local/gcp-simulator/randomness.js').SimulatorUuidProvider;
createSimulatorRandomness(permission, simulatorUuidProvider);
// @ts-expect-error A UUID provider is required; there is no native fallback.
createSimulatorRandomness(permission);
// @ts-expect-error Lifetime permission is required before the UUID provider.
createSimulatorRandomness(simulatorUuidProvider);
concreteSimulatorPlatform.randomUUID(permission);
// @ts-expect-error The native UUID provider also requires its permission.
concreteSimulatorPlatform.randomUUID();
// @ts-expect-error UUID generation rejects a forged empty permission.
concreteSimulatorPlatform.randomUUID({});
declare const simulatorWithoutUuid: Omit<typeof simulatorPlatform, 'randomUUID'>;
// @ts-expect-error Platform construction cannot silently omit UUID generation.
createCoreSimulator(permission, simulatorWithoutUuid);
