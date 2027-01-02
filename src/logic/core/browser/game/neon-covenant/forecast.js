import { LAB_CONTENT } from './content.js';
import { readableLabPages } from './reportPages.js';
import { hostingCost } from './research.js';
import { contractTerms as forecastTerms } from './contracts.js';

/**
 * @typedef {import('./operations.js').Allocation} Allocation
 * @typedef {import('./operations.js').OperatingLab & Parameters<typeof hostingCost>[0] & {teams:{research:number},research:Record<string,number>,morale:number,risk:number,trust:number,cash:number,decisions:number,outcome:string|null,lastIncidentCost:number,expired:string[],employees:Staff[],report:string[],incidentChains:Record<string,{stage:string}>}} Lab
 * @typedef {{id:string,name:string,fatigue:number,morale:number}} Staff
 * @typedef {{lab:Lab,world:{day:number},toast:string}} View
 * @typedef {{operations:Allocation,payroll:number,power:number,infrastructure:number,contractService:number,service:number,income:number,demand:number,throughput:number}} Flow
 * @typedef {{id:string,name:string,package:string,shiftsRemaining:number,clawback:number,delivery:boolean,missed:boolean}} Deadline
 * @typedef {{kind:string,advice:string}} Constraint
 * @typedef {{shift:number,closingCash:number,cashChange:number,researchGain:number,checkpoint:number,target:number,closingMorale:number,closingRisk:number,closingTrust:number,incidentCost:number,incidentChains:Lab['incidentChains'],payroll:number,power:number,hosting:number,infrastructure:number,contractService:number,income:number,demand:number,throughput:number,bottleneck:Constraint,deadlines:Deadline[],employees:Staff[],report:string[],outcome:string|null,operations:Allocation,deployments:Lab['deployments']}} Projection
 * @typedef {{command:string,accepted:boolean,message:string,cost:number,attention:number,progressChange:number,closingCashChange:number,before:Projection,after:Projection}} Comparison
 */
/**
 * Translate current capacity into the actionable research limit.
 * @param {Lab} lab Current lab.
 * @param {Flow} flow Operating capacity and per-client invoices.
 * @returns {Constraint} Dominant constraint and actionable advice.
 */
function bottleneck(lab, flow) {
  const constrained = flow.operations.projects.find(
    row => row.bottleneck.kind !== 'none'
  );
  if (constrained) return constrained.bottleneck;
  if (lab.research[lab.focus] >= LAB_CONTENT.projects[lab.focus].target)
    return {
      kind: 'checkpoint',
      advice:
        'Training is complete. Evaluate the current checkpoint and release, or select a new program.',
    };
  if (!lab.teams.research)
    return {
      kind: 'staffing',
      advice:
        'No researchers are assigned. Move a named employee into research; hardware alone cannot start training.',
    };
  if (lab.cooling < Math.min(flow.demand, lab.compute))
    return {
      kind: 'cooling',
      advice:
        'Cooling limits throughput. Repair cooling before adding more compute.',
    };
  if (lab.compute < Math.min(flow.demand, lab.cooling))
    return {
      kind: 'compute',
      advice:
        'Compute limits throughput. More racks help only while cooling has spare capacity.',
    };
  if (lab.morale < 50)
    return {
      kind: 'morale',
      advice:
        'Low morale reduces research yield. Arrange recovery or protect the next shift.',
    };
  return {
    kind: 'demand',
    advice:
      'Hardware meets the current research demand. Extra hardware alone adds no progress; staffing or a different program changes demand.',
  };
}

/**
 * Describe pending contracts without inventing income before actual fulfillment.
 * @param {View} state Current campaign.
 * @param {View} next Settlement projection.
 * @returns {Deadline[]} Exact deadline exposure.
 */
function deadlines(state, next) {
  return state.lab.contracts
    .filter(
      (/** @type {string} */ id) =>
        !state.lab.fulfilled.includes(id) && !state.lab.expired.includes(id)
    )
    .map((/** @type {string} */ id) => {
      const deal = LAB_CONTENT.contracts[id];
      const terms = forecastTerms(state.lab, id);
      return {
        id,
        name: deal.name,
        package: terms.name,
        shiftsRemaining: Math.max(0, terms.deadline - state.world.day),
        clawback: Math.ceil(terms.advance / 2),
        delivery: next.lab.fulfilled.includes(id),
        missed: next.lab.expired.includes(id),
      };
    });
}

/**
 * Bind projections to the same settlement and order rules used by the campaign.
 * @template State
 * @param {{read:(state:State)=>View,forecast:(lab:Lab)=>Flow,endShift:(state:State)=>State,manageLab:(state:State,command:string)=>State}} rules Campaign operations.
 * @returns {{forecastShift:(state:State)=>Projection,compareOrder:(state:State,command:string)=>Comparison,forecastPages:(state:State)=>{text:string}[],comparisonPages:(state:State,command:string)=>{text:string}[]}} Noncommitting queries.
 */
export function createForecaster({ read, forecast, endShift, manageLab }) {
  /**
   * Preview the exact next settlement without mutating state, time or attention.
   * @param {State} state Campaign to inspect.
   * @returns {Projection} Deterministic financial and human forecast.
   */
  function forecastShift(state) {
    const current = read(state);
    const lab = current.lab;
    const flow = forecast(lab);
    const next = read(endShift(state));
    const change = next.lab;
    return {
      shift: current.world.day,
      closingCash: change.cash,
      cashChange: change.cash - lab.cash,
      researchGain: change.research[lab.focus] - lab.research[lab.focus],
      checkpoint: change.research[lab.focus],
      target: LAB_CONTENT.projects[lab.focus].target,
      closingMorale: change.morale,
      closingRisk: change.risk,
      closingTrust: change.trust,
      incidentCost: lab.outcome ? 0 : change.lastIncidentCost,
      incidentChains: change.incidentChains,
      payroll: flow.payroll,
      power: flow.power,
      hosting: hostingCost(lab),
      infrastructure: flow.infrastructure,
      contractService: flow.contractService,
      income: flow.service + flow.income,
      demand: flow.demand,
      throughput: flow.throughput,
      bottleneck: bottleneck(lab, flow),
      deadlines: deadlines(current, next),
      employees: change.employees.map(person => ({
        id: person.id,
        name: person.name,
        fatigue: person.fatigue,
        morale: person.morale,
      })),
      report: change.report,
      outcome: change.outcome,
      operations: flow.operations,
      deployments: change.deployments,
    };
  }

  /**
   * Compare one proposed order against doing nothing, including its actual cost.
   * @param {State} state Current campaign.
   * @param {string} command Management order to preview, never commit.
   * @returns {Comparison} Free, reversible comparison.
   */
  function compareOrder(state, command) {
    const current = read(state);
    const candidate = manageLab(state, command);
    const proposed = read(candidate);
    const before = forecastShift(state);
    const after = forecastShift(candidate);
    return {
      command,
      accepted: JSON.stringify(proposed.lab) !== JSON.stringify(current.lab),
      message: proposed.toast,
      cost: current.lab.cash - proposed.lab.cash,
      attention: current.lab.decisions - proposed.lab.decisions,
      progressChange: after.researchGain - before.researchGain,
      closingCashChange: after.closingCash - before.closingCash,
      before,
      after,
    };
  }

  /**
   * Author readable pages for the shared dialogue presenter rather than clipping.
   * @param {State} state Campaign to inspect.
   * @returns {{text: string}[]} Forecast pages consumed by both game modes.
   */
  function forecastPages(state) {
    const f = forecastShift(state);
    const pages = [
      {
        text: `SHIFT ${f.shift} FORECAST. Closing cash ${f.closingCash}k (${f.cashChange}k change). Income ${f.income}k, payroll ${f.payroll}k, power ${f.power}k, hosting ${f.hosting}k, infrastructure ${f.infrastructure}k, contract service ${f.contractService}k. Reading this forecast costs no attention and never ends a shift.`,
      },
      {
        text: `Research +${f.researchGain}, checkpoint ${f.checkpoint}/${f.target}. Throughput ${f.throughput}/${f.demand}. Constraint: ${f.bottleneck.kind}. ${f.bottleneck.advice}`,
      },
      {
        text: `After settlement: morale ${f.closingMorale}, risk ${f.closingRisk}, trust ${f.closingTrust}. ${incidentWarning(f)}`,
      },
      ...f.employees.map(person => ({
        text: `${person.name}: projected fatigue ${person.fatigue}, morale ${person.morale}. Protected shifts and recovery reduce fatigue. Talk to this colleague about current concerns.`,
      })),
      ...f.deadlines.map(deadlinePage),
      ...f.operations.projects.map(row => ({
        text: `${LAB_CONTENT.projects[row.id].name}: ${row.users} users, adoption ${row.adoption}%, reliability ${row.reliability}%. Invoice ${row.revenue}k of ${row.maximumRevenue}k contracted maximum. ${row.bottleneck.advice}`,
      })),
      ...Object.entries(f.incidentChains)
        .filter(([, chain]) => chain.stage !== 'clear')
        .map(([id, chain]) => ({
          text: `${LAB_CONTENT.incidents[id].name}: ${chain.stage}. ${LAB_CONTENT.incidents[id].trigger} Response: ${LAB_CONTENT.incidents[id].responseCost}k. Assign staff or repair the cause. A full warning settlement precedes escalation; unresolved incidents are charged only once.`,
        })),
    ];
    if (f.outcome)
      pages.push({
        text: `Campaign resolution at this settlement: ${f.outcome}. This is a preview only. Return to the ledger if you intend to commit it.`,
      });
    return readableLabPages(pages);
  }

  /**
   * State incident exposure explicitly even when no remediation will be charged.
   * @param {Projection} f Current forecast.
   * @returns {string} Deterministic warning.
   */
  function incidentWarning(f) {
    if (f.incidentCost)
      return `Warning: this shift incurs ${f.incidentCost}k incident remediation. Repair the warned causes before settling.`;
    return 'No incident remediation is charged by this settlement.';
  }

  /**
   * Explain the exact state of a pending deadline in an individual readable page.
   * @param {Deadline} deal Deadline exposure.
   * @returns {{text: string}} Contract forecast page.
   */
  function deadlinePage(deal) {
    if (deal.delivery)
      return {
        text: `${deal.name}: delivered this shift. Its daily contract revenue begins with the following settlement.`,
      };
    if (deal.missed)
      return {
        text: `${deal.name}: deadline expires this shift. Clawback ${deal.clawback}k and trust loss are included in closing cash and trust.`,
      };
    return {
      text: `${deal.name} / ${deal.package}: ${deal.shiftsRemaining} shifts until its deadline. Missing it costs ${deal.clawback}k and trust. Evaluate and release the required model with its signed oversight, then serve at least 20% adoption at 70% reliability. Training alone is not delivery.`,
    };
  }

  /**
   * Show why an upgrade helps or fails to address the actual constraint.
   * @param {State} state Current campaign.
   * @param {string} command Proposed operation.
   * @returns {{text: string}[]} Honest no-charge comparison pages.
   */
  function comparisonPages(state, command) {
    const plan = compareOrder(state, command);
    if (!plan.accepted)
      return readableLabPages([
        {
          text: `NO ORDER COMMITTED. ${plan.message} Cash, attention and shift are unchanged.`,
        },
      ]);
    const pages = readableLabPages([
      {
        text: `PREVIEW ONLY: ${plan.message} Cost ${plan.cost}k and ${plan.attention} attention if committed. Nothing has been purchased or changed.`,
      },
      {
        text: `Research gain changes from ${plan.before.researchGain} to ${plan.after.researchGain}. Closing cash changes from ${plan.before.closingCash}k to ${plan.after.closingCash}k, including the order's cost. ${plan.after.bottleneck.advice}`,
      },
      {
        text: 'A continues; B returns. This is preview only: a separate confirmation is required before purchase. Only Ledger: End shift advances the economy.',
      },
    ]);
    return pages;
  }

  return { forecastShift, compareOrder, forecastPages, comparisonPages };
}
