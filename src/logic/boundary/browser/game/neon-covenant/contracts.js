import { LAB_CONTENT } from '../../../../core/browser/game/neon-covenant/content.js';
import { parseInfrastructure } from './infrastructure.js';
/** @typedef {import('../../../../core/browser/game/neon-covenant/contracts.js').Ledger} Ledger */
/** @typedef {import('../../../../core/browser/game/neon-covenant/contracts.js').Offer} Offer */
/** @typedef {{lab?:{rulesVersion:number,infrastructure:unknown,contracts:string[],fulfilled:string[],expired:string[],trust:number,morale:number,risk:number,cash:number,debt:number,contractTerms?:Record<string,string>,stakeholderStanding?:Record<string,number>},toast?:string}} Campaign */

/**
 * Decode a partner offer before applying campaign leverage rules.
 * @param {unknown} id Partner key.
 * @param {unknown} packageId Package chosen by the player.
 * @returns {{ok:true,value:Offer}|{ok:false,error:string}} Authored offer or rejection.
 */
export function parseContractOffer(id, packageId = 'balanced') {
  if (
    typeof id !== 'string' ||
    typeof packageId !== 'string' ||
    !Object.hasOwn(LAB_CONTENT.contracts, id) ||
    !Object.hasOwn(LAB_CONTENT.contracts[id].packages, packageId)
  )
    return { ok: false, error: 'Unknown offer. No terms or credits changed.' };
  return { ok: true, value: { id, packageId } };
}

/**
 * Rebuild signed packages and bounded constituency standings.
 * @param {unknown} raw Portable ledger.
 * @returns {{ok:true,value:Ledger & {contracts:string[]}}|{ok:false,error:'contracts'}} Parsed agreements or save error.
 */
export function parseContractLedger(raw) {
  const lab = /** @type {(Ledger & {contracts:string[]})|null} */ (raw);
  const failure = /** @type {const} */ ({ ok: false, error: 'contracts' });
  if (
    !Array.isArray(lab?.contracts) ||
    !lab.contractTerms ||
    !lab.stakeholderStanding
  )
    return failure;
  const ids = Object.keys(LAB_CONTENT.stakeholders);
  if (
    Object.keys(lab.contractTerms).length !== lab.contracts.length ||
    Object.keys(lab.stakeholderStanding).length !== ids.length
  )
    return failure;
  /** @type {Record<string,string>} */
  const contractTerms = {};
  for (const id of lab.contracts) {
    if (
      typeof id !== 'string' ||
      Object.hasOwn(contractTerms, id) ||
      !Object.hasOwn(lab.contractTerms, id)
    )
      return failure;
    const packageId = lab.contractTerms[id];
    if (typeof packageId !== 'string' || !parseContractOffer(id, packageId).ok)
      return failure;
    contractTerms[id] = packageId;
  }
  /** @type {Record<string,number>} */
  const stakeholderStanding = {};
  for (const id of ids) {
    const score = lab.stakeholderStanding[id];
    if (!Number.isInteger(score) || score < 0 || score > 100) return failure;
    stakeholderStanding[id] = score;
  }
  const ledger = {
    contracts: [...lab.contracts],
    contractTerms,
    stakeholderStanding,
  };
  return { ok: true, value: ledger };
}

/**
 * Migrate rules-seven fixed agreements without replaying advances or outcomes.
 * @param {Campaign} state Portable campaign.
 * @returns {Campaign} Upgraded state, or original invalid candidate.
 */
export function migrateContracts(state) {
  const lab = state.lab;
  if (
    lab?.rulesVersion !== 7 ||
    !parseInfrastructure(lab.infrastructure).ok ||
    !Array.isArray(lab.contracts) ||
    new Set(lab.contracts).size !== lab.contracts.length ||
    !lab.contracts.every(
      (/** @type {string} */ id) =>
        typeof id === 'string' && Object.hasOwn(LAB_CONTENT.contracts, id)
    ) ||
    !Array.isArray(lab.fulfilled) ||
    !Array.isArray(lab.expired) ||
    !Number.isInteger(lab.trust) ||
    !Number.isInteger(lab.morale) ||
    !Number.isInteger(lab.risk) ||
    !Number.isInteger(lab.cash) ||
    !Number.isInteger(lab.debt)
  )
    return state;
  const standing = Object.fromEntries(
    Object.keys(LAB_CONTENT.stakeholders).map(id => {
      const observed =
        id === 'workforce'
          ? 30 + Math.round(lab.morale * 0.4)
          : id === 'regulator'
            ? 65 - Math.round(lab.risk * 0.5)
            : id === 'investor'
              ? 50 + Math.sign(lab.cash - lab.debt) * 10
              : 35 + Math.round(lab.trust * 0.3);
      return [id, Math.min(100, Math.max(0, observed))];
    })
  );
  const upgraded = {
    ...state,
    lab: {
      ...lab,
      rulesVersion: 8,
      contractTerms: Object.fromEntries(
        lab.contracts.map((/** @type {string} */ id) => [id, 'balanced'])
      ),
      stakeholderStanding: standing,
    },
    toast:
      'Negotiation ledger upgraded. Existing agreements retain their original terms and paid advances; no settlement is replayed.',
  };
  return upgraded;
}
