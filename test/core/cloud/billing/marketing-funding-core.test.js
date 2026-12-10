import { planMarketingFunding } from '../../../../src/core/cloud/billing/marketing-funding-core.js';

const balances = { paid: 6, paymentMethod: 1, registered: 2, anonymous: 5 };
const quote = { priceCredits: 20, costCredits: 10 };

describe('marketing funding', () => {
  it('combines paid credits and all eligible subsidy pools in priority order', () => {
    expect(planMarketingFunding('paymentMethod', balances, quote)).toEqual({
      paidCredits: 6,
      subsidies: { paymentMethod: 1, registered: 2, anonymous: 4 },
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
    ).toEqual({ paidCredits: 0, subsidies: { registered: 2, anonymous: 4 } });
  });

  it('declines the entire operation when the eligible pools are insufficient', () => {
    expect(planMarketingFunding('anonymous', balances, quote)).toBeNull();
    expect(balances.anonymous).toBe(5);
  });

  it('covers an anonymous request using only the anonymous pool', () => {
    expect(
      planMarketingFunding('anonymous', balances, {
        priceCredits: 10,
        costCredits: 5,
      })
    ).toEqual({ paidCredits: 0, subsidies: { anonymous: 5 } });
  });

  it('spends purchased credits before subsidy for a buyer without a saved method', () => {
    expect(planMarketingFunding('registered', balances, quote)).toEqual({
      paidCredits: 6,
      subsidies: { registered: 2, anonymous: 5 },
    });
  });

  it('uses paid credits alone when they cover the quote', () => {
    expect(
      planMarketingFunding('paymentMethod', balances, {
        priceCredits: 6,
        costCredits: 3,
      })
    ).toEqual({ paidCredits: 6, subsidies: {} });
  });

  it('rounds a fractional direct cost up once and skips empty pools', () => {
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
