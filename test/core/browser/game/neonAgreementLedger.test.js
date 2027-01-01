import { expect, test } from '@jest/globals';
import { LAB_CONTENT } from '../../../../src/logic/core/browser/game/neon-covenant/content.js';
import {
  createContractLedger,
  availableContractPackages,
  negotiateContract,
  contractTerms,
  validContractLedger,
} from '../../../../src/core/browser/game/neon-covenant/contracts.js';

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
      const message = negotiateContract(next, id, offer);
      expect({
        message,
        next,
        terms: contractTerms(next, id),
        valid: validContractLedger(next),
      }).toMatchSnapshot();
    }
  }
);
