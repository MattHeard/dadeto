import { planMarketingFunding } from '../../../../src/core/cloud/billing/marketing-funding-core.js';

const balances = { paid: 6, paymentMethod: 1, registered: 2, anonymous: 12 };
const quote = { priceCredits: 20, costCredits: 10 };

describe('marketing funding', () => {
  it('combines paid credits and all eligible subsidy pools in priority order', () => {
    expect(planMarketingFunding('paymentMethod', balances, quote)).toEqual({
      paidCredits: 6,
      subsidies: { paymentMethod: 1, registered: 2, anonymous: 11 },
    });
  });

  it('uses the registered pool before anonymous subsidy', () => {
    expect(
      planMarketingFunding(
        'registered',
        { ...balances, paid: 0 },
        {
          priceCredits: 10,
          costCredits: 6,
        }
      )
    ).toEqual({ paidCredits: 0, subsidies: { registered: 2, anonymous: 8 } });
  });

  it('declines when the pool covers direct cost but falls short of retail', () => {
    expect(planMarketingFunding('anonymous', balances, quote)).toBeNull();
    expect(balances.anonymous).toBe(12);
  });

  it('covers an anonymous request using only the anonymous pool', () => {
    expect(
      planMarketingFunding('anonymous', balances, {
        priceCredits: 10,
        costCredits: 5,
      })
    ).toEqual({ paidCredits: 0, subsidies: { anonymous: 10 } });
  });

  it('spends purchased credits before subsidy for a buyer without a saved method', () => {
    expect(planMarketingFunding('registered', balances, quote)).toEqual({
      paidCredits: 6,
      subsidies: { registered: 2, anonymous: 12 },
    });
  });

  it('uses the positive-balance pool before even a sufficient paid balance', () => {
    expect(
      planMarketingFunding('paymentMethod', balances, {
        priceCredits: 6,
        costCredits: 3,
      })
    ).toEqual({ paidCredits: 5, subsidies: { paymentMethod: 1 } });
  });

  it('skips empty pools', () => {
    expect(
      planMarketingFunding(
        'paymentMethod',
        {
          ...balances,
          paymentMethod: 0,
        },
        { priceCredits: 8, costCredits: 5 }
      )
    ).toEqual({
      paidCredits: 6,
      subsidies: { registered: 2 },
    });
  });
});
