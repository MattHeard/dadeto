import {
  createEvaluations,
  evaluationOrder,
} from '../../../../src/logic/core/browser/game/neon-covenant/evaluation.js';
import { createPrograms } from '../../../../src/logic/core/browser/game/neon-covenant/research.js';
import { createInfrastructure } from '../../../../src/logic/core/browser/game/neon-covenant/infrastructure.js';
import {
  migrateContracts,
  parseContractLedger,
  parseContractOffer,
} from '../../../../src/logic/boundary/browser/game/neon-covenant/contracts.js';
import { expect, test } from '@jest/globals';
import { LAB_CONTENT } from '../../../../src/logic/core/browser/game/neon-covenant/content.js';
import {
  createContractLedger,
  contractOversightSatisfied,
  settleStakeholders,
  availableContractPackages,
  negotiateContract,
  contractTerms,
} from '../../../../src/logic/core/browser/game/neon-covenant/contracts.js';

test.each(Object.keys(LAB_CONTENT.contracts))(
  'locks the terms and cost of each %s package',
  id => {
    const lab = {
      ...createContractLedger(),
      commitmentPolicies: { attribution: false },
      cash: 0,
      trust: 97,
      contracts: [],
      expired: [],
      fulfilled: [],
      promises: [],
    };
    for (const stakeholder of Object.keys(lab.stakeholderStanding))
      lab.stakeholderStanding[stakeholder] = 55;
    const offers = availableContractPackages(lab, id);
    expect(offers).toEqual(['balanced', 'community', 'priority']);
    for (const offer of offers) {
      const next = structuredClone(lab);
      const message = negotiateContract(
        next,
        parseContractOffer(id, offer).value
      );
      expect({
        message,
        next,
        terms: contractTerms(next, id),
        valid: parseContractLedger(next).ok,
      }).toMatchSnapshot();
    }
  }
);

test('rejects duplicate or forged agreements and out-of-range standing', () => {
  const ledger = {
    ...createContractLedger(),
    contracts: ['clinic'],
    contractTerms: { clinic: 'balanced' },
  };
  const failure = { ok: false, error: 'contracts' };
  const stakeholderStanding = {
    ...ledger.stakeholderStanding,
    clinic: 0,
    investor: 100,
  };
  const valid = { ...ledger, stakeholderStanding };
  expect(parseContractLedger(valid)).toStrictEqual({ ok: true, value: valid });
  for (const input of [
    null,
    {},
    ...[
      { contracts: 'clinic' },
      { contractTerms: null },
      { stakeholderStanding: null },
      { stakeholderStanding: {} },
      { contractTerms: { ...ledger.contractTerms, x: 'balanced' } },
      {
        contracts: ['clinic', 'clinic'],
        contractTerms: { clinic: 'balanced', x: 'balanced' },
      },
      { contractTerms: { x: 'balanced' } },
      { contracts: [['clinic']] },
      { contractTerms: { clinic: undefined } },
      { contractTerms: { clinic: 'fake' } },
      ...[-1, 101, 0.5].map(clinic => ({
        stakeholderStanding: { ...stakeholderStanding, clinic },
      })),
    ].map(change => ({ ...ledger, ...change })),
  ])
    expect(parseContractLedger(input)).toEqual(failure);
  for (const args of [
    [['clinic']],
    ['fake'],
    ['clinic', 'fake'],
    ['clinic', ['balanced']],
    ['toString'],
  ])
    expect(parseContractOffer(...args)).toEqual({
      ok: false,
      error: 'Unknown offer. No terms or credits changed.',
    });
});

test('upgrades a fixed agreement once without replaying its advance', () => {
  const lab = {
    rulesVersion: 7,
    infrastructure: createInfrastructure(),
    contracts: ['clinic', 'transit'],
    expired: [],
    fulfilled: [],
    trust: 61,
    morale: 71,
    risk: 31,
    cash: 100,
    debt: 40,
  };
  const upgraded = migrateContracts({ lab });
  expect(upgraded).toMatchSnapshot();
  expect(migrateContracts(upgraded)).toBe(upgraded);
  for (const change of [
    { infrastructure: null },
    { contracts: null },
    { contracts: ['clinic', 'clinic'] },
    { contracts: ['clinic', 'unknown'] },
    { contracts: [['clinic']] },
    ...['expired', 'fulfilled', 'trust', 'morale', 'risk', 'cash', 'debt'].map(
      key => ({ [key]: null })
    ),
  ]) {
    const state = { lab: { ...lab, ...change } };
    expect(migrateContracts(state)).toBe(state);
  }
});

test('distinguishes relationship leverage, active exclusivity and oversight', () => {
  expect(availableContractPackages({}, 'unknown')).toEqual([]);
  expect(availableContractPackages({}, 'clinic')).toEqual(['balanced']);
  expect(contractTerms({}, 'clinic')).toEqual(
    LAB_CONTENT.contracts.clinic.packages.balanced
  );
  expect(
    contractTerms({ contractTerms: { clinic: 'unknown' } }, 'clinic')
  ).toEqual(LAB_CONTENT.contracts.clinic.packages.balanced);
  const lab = {
    ...createContractLedger(),
    cash: 0,
    trust: 12,
    contracts: [],
    expired: [],
    fulfilled: [],
    promises: [],
    commitmentPolicies: { attribution: false },
  };
  const priority = parseContractOffer('clinic', 'priority').value;
  const transit = parseContractOffer('transit').value;
  expect(negotiateContract(lab, priority)).toBe(
    'That package needs stronger partner or investor leverage. No order committed.'
  );
  lab.promises = ['mae'];
  expect(availableContractPackages(lab, 'clinic')).toEqual([
    'balanced',
    'community',
  ]);
  lab.promises = ['ada'];
  expect(availableContractPackages(lab, 'helios')).toEqual([
    'balanced',
    'community',
  ]);
  lab.fulfilled = ['helios'];
  expect(availableContractPackages(lab, 'transit')).toEqual([
    'balanced',
    'priority',
  ]);
  const competing = structuredClone(lab);
  negotiateContract(competing, transit);
  const locked =
    'An exclusive agreement is still active. Deliver it or let its deadline resolve before signing another.';
  expect(negotiateContract(competing, priority)).toBe(locked);
  negotiateContract(lab, priority);
  expect(negotiateContract(lab, priority)).toBe(
    'This agreement is already signed.'
  );
  expect(negotiateContract(lab, transit)).toBe(locked);
  lab.expired = ['clinic'];
  expect(negotiateContract(lab, transit)).toContain('signed');
  for (const [packageId, human, autonomous] of [
    ['balanced', true, true],
    ['community', true, false],
    ['priority', false, true],
  ]) {
    lab.contractTerms.clinic = packageId;
    for (const [oversight, expected] of [
      ['human', human],
      ['autonomous', autonomous],
    ]) {
      lab.programs = { atlas: { settings: { oversight } } };
      expect(contractOversightSatisfied(lab, 'clinic')).toBe(expected);
    }
  }
});

test('settles constituencies at the actual service and solvency thresholds', () => {
  const rows = [];
  for (const [morale, risk, cash, debt, register, data, incidentCost] of [
    [75, 35, 75, 25, true, 'licensed', 0],
    [35, 36, 25, 25, true, 'licensed', 1],
    [34, 55, 24, 0, false, 'licensed', 0],
    [74, 34, 30, 31, false, 'licensed', 1],
    [76, 54, 76, 25, true, 'scraped', 0],
    [76, 34, 76, 25, false, 'licensed', 0],
  ]) {
    const lab = {
      ...createContractLedger(),
      morale,
      risk,
      cash,
      debt,
      data,
      commitmentPolicies: { register },
      deployed: [],
      expired: [],
      fulfilled: [],
    };
    for (const [adoption, reliability] of [
      [20, 70],
      [19, 70],
      [20, 69],
      [21, 71],
    ]) {
      const next = structuredClone(lab);
      next.fulfilled = ['clinic', 'transit'];
      if (adoption === 21) next.expired = ['transit'];
      if (morale === 75 && adoption === 19) {
        next.deployed = ['atlas'];
        next.evaluations = { atlas: { reliability: null } };
      }
      settleStakeholders(next, incidentCost, {
        projects: [
          { id: 'atlas', adoption, reliability },
          { id: 'lumen', adoption: 20, reliability: 70 },
        ],
      });
      rows.push(next.stakeholderStanding);
    }
    settleStakeholders(lab, incidentCost, { projects: [] });
    rows.push(lab.stakeholderStanding);
  }
  expect(rows).toMatchSnapshot();
});

test('rejects unexpected constituencies and non-string partner keys before lookup', () => {
  const ledger = {
    ...createContractLedger(),
    contracts: ['clinic'],
    contractTerms: { clinic: 'balanced' },
  };
  expect(
    parseContractLedger({
      ...ledger,
      stakeholderStanding: { ...ledger.stakeholderStanding, extra: 50 },
    }).ok
  ).toBe(false);
  expect(
    parseContractLedger({ ...ledger, contracts: [{ toString: null }] }).ok
  ).toBe(false);
  const state = {};
  expect(migrateContracts(state)).toBe(state);
  const lab = {
    rulesVersion: 7,
    infrastructure: createInfrastructure(),
    contracts: [],
    expired: [],
    fulfilled: [],
    trust: 50,
    morale: 50,
    risk: 10,
    cash: 20,
    debt: 40,
  };
  expect(migrateContracts({ lab }).lab.stakeholderStanding.investor).toBe(40);
  expect(availableContractPackages({ promises: ['mae'] }, 'transit')).toEqual([
    'balanced',
    'community',
  ]);
});

test('regulator rewards current evidence only with licensed data', () => {
  const research = { atlas: 38, ghost: 0, lumen: 0 };
  const lab = {
    ...createContractLedger(),
    focus: 'atlas',
    teams: { safety: 1 },
    research,
    programs: createPrograms({ research }),
    evaluations: createEvaluations(),
    evaluated: {},
    testingBudget: 6,
    deployed: ['atlas'],
    risk: 10,
    morale: 50,
    expired: [],
    fulfilled: [],
    cash: 80,
    debt: 0,
    commitmentPolicies: { register: true },
    data: 'licensed',
  };
  for (const id of ['reliability', 'rights', 'oversight'])
    evaluationOrder(lab, { verb: 'probe', id });
  const before = lab.stakeholderStanding.regulator;
  settleStakeholders(lab, 0, { projects: [] });
  expect(lab.stakeholderStanding.regulator).toBe(before + 1);
  lab.deployed = [];
  lab.data = 'scraped';
  settleStakeholders(lab, 0, { projects: [] });
  expect(lab.stakeholderStanding.regulator).toBe(before - 1);
});
