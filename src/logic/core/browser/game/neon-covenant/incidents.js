import { LAB_CONTENT } from './content.js';
import { evaluationComplete } from './evaluation.js';
import { recordFromKeys } from './recordFromKeys.js';
/**
 * @typedef {{stage:'clear'|'warning'|'intervention'|'incident'|'recovery', warnedAt:number, charged:boolean, episodes:number}} Chain
 * @typedef {{incidentChains:Record<string,Chain>, incidentGrace:number,lastIncidentCost:number}} History
 * @typedef {History & Parameters<typeof evaluationComplete>[0] & {teams:{safety:number},deployed:string[],cooling:number,trust:number,incidents:number}} Settlement
 * @typedef {{progress:number,demand:number,supportDemand:number,supportCapacity:number}} Flow
 */
const INCIDENTS = LAB_CONTENT.incidents;

/**
 * Start independent, persistable incident episodes without historical invention.
 * @returns {Record<string, Chain>} Initial causal chains.
 */
export function createIncidentChains() {
  return recordFromKeys(Object.keys(INCIDENTS), () => ({
    stage: 'clear',
    warnedAt: 0,
    charged: false,
    episodes: 0,
  }));
}

/**
 * Derive the four causes from operations rather than generic metric thresholds.
 * @param {Settlement} lab Settling ledger with updated research.
 * @param {Flow} flow Actual throughput and research gain.
 * @returns {Record<string, boolean>} Conditions needing attention.
 */
function causes(lab, flow) {
  return {
    heat: flow.progress > 0 && flow.demand > lab.cooling,
    evaluation:
      (flow.progress > 0 && !lab.teams.safety) ||
      lab.deployed.some(id => !evaluationComplete(lab, id)),
    rights:
      lab.data === 'scraped' &&
      Object.values(lab.research).some(progress => progress > 0),
    support: flow.supportDemand > flow.supportCapacity,
  };
}

/**
 * Advance one episode, retaining its charge until two safe settlements recover it.
 * @param {Chain} chain Persisted episode being settled.
 * @param {boolean} hazardous Whether its actual cause remains present.
 * @param {number} day Settlement index for a full warning interval.
 * @param {number} grace Protected migration settlements remaining.
 * @returns {boolean} Whether this settlement incurs its first remediation charge.
 */
function advance(chain, hazardous, day, grace) {
  if (!hazardous) {
    if (chain.stage === 'recovery') {
      chain.stage = 'clear';
      chain.charged = false;
      chain.warnedAt = 0;
    } else if (chain.stage !== 'clear') chain.stage = 'recovery';
    return false;
  }
  if (chain.stage === 'incident') return false;
  if (chain.charged) {
    chain.stage = 'incident';
    return false;
  }
  if (chain.stage !== 'warning') {
    chain.stage = 'warning';
    chain.warnedAt = day;
    return false;
  }
  if (grace || day <= chain.warnedAt) return false;
  chain.stage = 'incident';
  chain.charged = true;
  chain.episodes++;
  return true;
}

/**
 * Settle causal chains once and publish costs alongside the actual financial report.
 * @param {Settlement} lab Mutable settlement clone.
 * @param {Flow} flow Actual operating forecast.
 * @param {number} day Shift being settled.
 * @param {string[]} report Settlement explanations to append.
 * @returns {number} Total newly incurred remediation costs.
 */
export function settleIncidents(lab, flow, day, report) {
  const active = causes(lab, flow);
  let cost = 0;
  for (const [id, definition] of Object.entries(INCIDENTS)) {
    const chain = lab.incidentChains[id];
    if (advance(chain, active[id], day, lab.incidentGrace)) {
      cost += definition.cost;
      lab.incidents++;
      lab.trust = Math.max(0, lab.trust - definition.trustLoss);
      report.push(
        `${definition.name}: incident; ${definition.cost}k remediation charged once.`
      );
    } else if (chain.stage !== 'clear') {
      report.push(
        `${definition.name}: ${chain.stage}. ${definition.trigger} Response: ${definition.responseDetail || `${definition.responseCost}k`}. Unresolved incidents are not charged again.`
      );
    }
  }
  lab.incidentGrace = Math.max(0, lab.incidentGrace - 1);
  lab.lastIncidentCost = cost;
  return cost;
}

/**
 * Commit a disclosed intervention without pretending that triage fixes its cause.
 * @param {{incidentChains:Record<string,Chain>,teams:{safety:number},cash:number,cooling:number,data:string,morale:number}} lab Mutable order clone.
 * @param {'evaluation'|'heat'|'rights'|'support'} id Authored causal chain identifier.
 * @returns {string} Accepted or rejected response explanation.
 */
export function intervene(lab, id) {
  const definition = INCIDENTS[id];
  const chain = lab.incidentChains[id];
  if (chain.stage !== 'warning' && chain.stage !== 'incident')
    return 'No pending response. Inspect the incident register.';
  if (id === 'evaluation' && !lab.teams.safety)
    return 'Assign an evaluator before checkpoint review.';
  if (id === 'evaluation')
    return 'Sable: complete representative probes at the evaluation console. Incident triage cannot grant release evidence.';
  if (lab.cash < definition.responseCost)
    return `Need ${definition.responseCost}k credits. Response rejected.`;
  lab.cash -= definition.responseCost;
  if (id === 'heat') lab.cooling += 4;
  if (id === 'rights') lab.data = 'licensed';
  if (id === 'support') {
    lab.morale = Math.min(100, lab.morale + 6);
    // Triage postpones escalation, but staffing must resolve the underlying load.
  }
  chain.stage = 'intervention';
  return `${definition.response}: ${definition.responseCost}k. Review the next forecast; persistent causes still need repair.`;
}

/**
 * Give the responsible colleague a concrete follow-up, including genuine recovery.
 * @param {Pick<History,"incidentChains">} lab Operating ledger.
 * @param {string} employeeId Named colleague being consulted.
 * @returns {string[]} Current owned warnings and responses.
 */
export function incidentThoughts(lab, employeeId) {
  return Object.entries(INCIDENTS)
    .filter(
      ([id, definition]) =>
        definition.owner === employeeId &&
        lab.incidentChains[id].stage !== 'clear'
    )
    .map(
      ([id, definition]) =>
        `${definition.name}: ${lab.incidentChains[id].stage}. ${definition.trigger} ${definition.response}: ${definition.responseDetail || `${definition.responseCost}k`}. Fix the cause, not just the warning light.`
    );
}
