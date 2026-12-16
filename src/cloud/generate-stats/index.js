import {
  Storage,
  cors,
  express,
  functions,
  getAuth,
  getFirestore,
  getEnvironmentVariables,
  initializeApp,
  OAuth2Client,
  fetchFn,
  crypto,
} from './generate-stats-gcf.js';
import { createGenerateStatsHandle } from '../../core/cloud/generate-stats/run.js';
import { createSchedulerRequestVerifier } from '../../core/cloud/generate-stats/scheduler-auth.js';
import { createGenerateStatsEffectAdapters } from './effect-adapters.js';
import { createSaveStatsHtml } from './storage-effect-adapter.js';

const environment = getEnvironmentVariables();
const oidcClient = new OAuth2Client();
const verifySchedulerRequest = createSchedulerRequestVerifier({
  verifyIdToken: (token, audience) => oidcClient.verifyIdToken({ idToken: token, audience }),
  audience: environment.GENERATE_STATS_SCHEDULER_AUDIENCE,
  serviceAccountEmail: environment.GENERATE_STATS_SCHEDULER_EMAIL,
});

const handle = createGenerateStatsHandle({
  async loadActivity(day) {
    const [bytes] = await new Storage().bucket(environment.DENDRITE_ACTIVITY_BUCKET)
      .file("prices/activity/" + day + ".json").download();
    return JSON.parse(bytes.toString("utf8"));
  },
  saveStatsHtml: createSaveStatsHtml(new Storage()),
  cors,
  express,
  functions,
  getAuth,
  getFirestore,
  getEnvironmentVariables: () => environment,
  initializeApp,
  verifySchedulerRequest,
  ...createGenerateStatsEffectAdapters(fetchFn),
  crypto,
});

export { handle };
