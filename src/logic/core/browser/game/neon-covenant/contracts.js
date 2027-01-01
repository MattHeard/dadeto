import { LAB_CONTENT } from './content.js';
import { recordFromKeys } from './recordFromKeys.js';
import { evaluationComplete } from './evaluation.js';

/**
 * @typedef {{contractTerms:Record<string,string>,stakeholderStanding:Record<string,number>}} Ledger
 * @typedef {{stakeholderStanding?:Record<string,number>,promises?:string[],fulfilled?:string[]}} Leverage
 * @typedef {Ledger & Leverage & {contracts:string[],expired:string[],fulfilled:string[],cash:number,trust:number,commitmentPolicies:{attribution:boolean,register:boolean}}} Negotiation
 * @typedef {Parameters<typeof evaluationComplete>[0] & {stakeholderStanding:Record<string,number>,morale:number,risk:number,cash:number,debt:number,expired:string[],fulfilled:string[],deployed:string[],commitmentPolicies:{register:boolean}}} Settlement
 * @typedef {{id:string,packageId:string}} Offer
 */
const STAKEHOLDER_IDS = Object.keys(LAB_CONTENT.stakeholders);

/**
 * Create independently mutable signed terms and stakeholder standings.
 * @returns {Ledger} Fresh contract and constituency ledgers.
 */
export function createContractLedger() {
  return {
    contractTerms: {},
    stakeholderStanding: recordFromKeys(
      STAKEHOLDER_IDS,
      id => LAB_CONTENT.stakeholders[id].starting
    ),
  };
}

/**
 * Resolve authored economic and service terms for a signed agreement.
 * @param {{contractTerms?:Record<string,string>}} lab Current campaign ledger.
 * @param {string} id Authored partner id.
 * @returns {typeof LAB_CONTENT.contracts[string]['packages'][string]} Selected trusted package, or balanced legacy terms.
 */
export function contractTerms(lab, id) {
  const deal = LAB_CONTENT.contracts[id];
  const selected = lab.contractTerms?.[id];
  return (selected && deal.packages[selected]) || deal.packages.balanced;
}

/**
 * Reveal negotiation packages only after their relationship leverage is earned.
 * @param {Leverage} lab Current campaign.
 * @param {string} id Authored partner.
 * @returns {string[]} Package identifiers available to negotiate.
 */
export function availableContractPackages(lab, id) {
  const deal = LAB_CONTENT.contracts[id];
  if (!deal) return [];
  const packages = ['balanced'];
  const leverage =
    /** @type {Record<string, {stakeholder: string, promise: string}>} */ ({
      clinic: { stakeholder: 'clinic', promise: 'mae' },
      transit: { stakeholder: 'transit', promise: 'mae' },
      helios: { stakeholder: 'regulator', promise: 'ada' },
    })[id];
  if (
    (lab.stakeholderStanding?.[leverage.stakeholder] ?? 0) >= 55 ||
    lab.promises?.includes(leverage.promise)
  )
    packages.push('community');
  if (
    (lab.stakeholderStanding?.investor || 0) >= 55 ||
    (lab.fulfilled?.length ?? 0) > 0
  )
    packages.push('priority');
  return packages;
}

/**
 * Accept a disclosed offer and persist its package, advance and stakeholder effects.
 * @param {Negotiation} lab Mutable planning ledger.
 * @param {Offer} order Parsed partner and package.
 * @returns {string} Outcome message; rejected offers never mutate the ledger.
 */
export function negotiateContract(lab, order) {
  const { id, packageId } = order;
  const deal = LAB_CONTENT.contracts[id];
  if (lab.contracts.some(signed => signed === id))
    return 'This agreement is already signed.';
  if (!new Set(availableContractPackages(lab, id)).has(packageId))
    return 'That package needs stronger partner or investor leverage. No order committed.';
  const expired = new Set(lab.expired);
  const fulfilled = new Set(lab.fulfilled);
  const active = lab.contracts.filter(
    (/** @type {string} */ contractId) =>
      !fulfilled.has(contractId) && !expired.has(contractId)
  );
  const locked = active.some(
    (/** @type {string} */ contractId) =>
      contractTerms(lab, contractId).exclusive
  );
  const offer = deal.packages[packageId];
  if (locked || (offer.exclusive && active.length))
    return 'An exclusive agreement is still active. Deliver it or let its deadline resolve before signing another.';
  lab.contracts.push(id);
  lab.contractTerms[id] = packageId;
  lab.cash += offer.advance;
  lab.trust = Math.min(100, Math.max(0, lab.trust + deal.trust));
  if (offer.attribution) lab.commitmentPolicies.attribution = true;
  for (const [stakeholder, change] of Object.entries(offer.impact))
    lab.stakeholderStanding[stakeholder] = Math.min(
      100,
      Math.max(0, lab.stakeholderStanding[stakeholder] + change)
    );
  return `${deal.name}: ${offer.name} signed. ${offer.advance}k advance; deliver by shift ${offer.deadline}. ${offer.daily}k maximum income, ${offer.serviceCost}k service cost per shift. ${offer.exclusive ? 'Other deals wait until this exclusive term resolves.' : 'No exclusivity.'}`;
}

/**
 * Determine whether a project satisfies its negotiated oversight clause.
 * @param {{contractTerms:Record<string,string>,programs:Record<string,{settings:Record<string,string>}>}} lab Campaign.
 * @param {string} id Signed agreement.
 * @returns {boolean} Whether the released program meets its signed ceiling.
 */
export function contractOversightSatisfied(lab, id) {
  const deal = LAB_CONTENT.contracts[id];
  const oversight = contractTerms(lab, id).oversight;
  const actual = lab.programs[deal.project].settings.oversight;
  return (
    oversight === 'any' ||
    (oversight === 'human' && actual !== 'autonomous') ||
    (oversight === 'autonomous' && actual === 'autonomous')
  );
}

/**
 * Settle independently observable constituencies after one real shift.
 * @param {Settlement} lab Settled campaign.
 * @param {number} incidentCost Actual one-time incident charges this shift.
 * @param {{projects:{id:string,adoption:number,reliability:number}[]}} operations Current operating reliability by project.
 * @returns {void} Updates only bounded stakeholder standings.
 */
export function settleStakeholders(lab, incidentCost, operations) {
  const expired = new Set(lab.expired);
  const fulfilled = new Set(lab.fulfilled);
  const serviceDelta = (
    /** @type {string} */ contractId,
    /** @type {string} */ projectId
  ) => {
    if (expired.has(contractId)) return -1;
    if (!fulfilled.has(contractId)) return 0;
    const performance = operations.projects.find(row => row.id === projectId);
    return performance &&
      performance.adoption >= 20 &&
      performance.reliability >= 70
      ? 1
      : -2;
  };
  /** @type {Record<string, number>} */
  const effects = {
    workforce:
      (lab.morale >= 75 ? 1 : 0) -
      (lab.morale < 35 ? 2 : 0) -
      (incidentCost > 0 ? 2 : 0),
    clinic: serviceDelta('clinic', 'atlas'),
    transit: serviceDelta('transit', 'lumen'),
    regulator:
      lab.data === 'licensed' &&
      lab.risk <= 35 &&
      lab.commitmentPolicies.register &&
      lab.deployed.every((/** @type {string} */ id) =>
        evaluationComplete(lab, id)
      )
        ? 1
        : lab.data === 'scraped' || lab.risk >= 55
          ? -2
          : 0,
    investor:
      lab.cash >= lab.debt + 50
        ? 1
        : lab.cash < 25 || lab.cash < lab.debt
          ? -1
          : 0,
  };
  for (const id of STAKEHOLDER_IDS)
    lab.stakeholderStanding[id] = Math.min(
      100,
      Math.max(0, lab.stakeholderStanding[id] + effects[id])
    );
}
