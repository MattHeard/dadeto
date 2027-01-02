import { expect, test, Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { createCampaignAct } from '../../src/logic/core/browser/game/neon-covenant/campaign.js';
import { createDeployments } from '../../src/logic/core/browser/game/neon-covenant/operations.js';
import { createNeonState } from '../../src/core/browser/game/neon-covenant/simulation.js';
import { manageLab } from '../../src/core/browser/game/neon-covenant/management.js';
import { validLabSave } from '../../src/core/browser/game/neon-covenant/neonCovenant.js';
import { NEON_CAMPAIGN_ROUTES } from '../helpers/neonCampaignRoutes.js';

const RESOLUTIONS = [
  ['insolvent', 'creditors take control'],
  ['acquired', 'Helios takes the keys'],
  ['gilded-cage', 'restrictions earned by its record'],
  ['city-covenant', 'clinic and transit union share ownership'],
  ['independent', 'keeps the keys without a new outside owner'],
  ['quiet-lab', 'keeps the keys without a new outside owner'],
] as const;

const SCENARIO_LAUNCHES = [
  {
    id: 'clinicLaunch',
    deadline: 8,
    objective: 'Atlas pilot 20; cash stays positive by shift 8.',
    starts: (state: Record<string, any>) => {
      expect(state.lab.cash).toBe(100);
      expect(state.lab.research.atlas).toBe(14);
    },
    finish: async (choose: (command: string) => Promise<any>, state: any) => {
      await choose('page:ledger');
      state = await choose('shift');
      expect(state.lab.scenario.status).toBe('success');
      expect(state.lab.research.atlas).toBeGreaterThanOrEqual(20);
      expect(state.lab.cash).toBeGreaterThan(0);
    },
  },
  {
    id: 'autonomyPilot',
    deadline: 10,
    objective: 'Ghost pilot 32; pass all three current probes by shift 10.',
    starts: (state: Record<string, any>) => {
      expect(state.lab.focus).toBe('ghost');
      expect(state.lab.cash).toBe(120);
      expect(state.lab.research.ghost).toBe(24);
      expect(state.lab.programs.ghost.settings.specialization).toBe(
        'maintenance'
      );
    },
    finish: async (choose: (command: string) => Promise<any>, state: any) => {
      await choose('page:ledger');
      state = await choose('shift');
      for (const id of ['ada', 'jun']) {
        await choose('page:recruitment');
        await choose(`page:employee:${id}`);
        await choose(`assign:${id}:service`);
      }
      for (const [index, id] of [
        'reliability',
        'rights',
        'oversight',
      ].entries()) {
        if (index === 0) {
          await choose('page:research');
          await choose('page:tests');
        } else await choose('page:tests');
        await choose(`page:testcase:${id}`);
        state = await choose(`test:probe:${id}`);
      }
      expect(state.lab.scenario.status).toBe('active');
      await choose('page:ledger');
      state = await choose('shift');
      expect(state.lab.scenario.status).toBe('success');
      expect(state.lab.research.ghost).toBeGreaterThanOrEqual(32);
      expect(state.lab.cash).toBeGreaterThan(0);
      expect(state.lab.evaluated.ghost).toBe(state.lab.research.ghost);
    },
  },
  {
    id: 'brownoutRecovery',
    deadline: 12,
    objective:
      'Clear the heat warning, avoid an incident, and stay solvent by shift 12.',
    starts: (state: Record<string, any>) => {
      expect(state.lab.cash).toBe(80);
      expect(state.lab.incidentChains.heat.stage).toBe('warning');
      expect(state.lab.incidentChains.heat.warnedAt).toBe(1);
    },
    finish: async (choose: (command: string) => Promise<any>, state: any) => {
      await choose('page:infrastructure');
      await choose('cooling');
      await choose('page:ledger');
      state = await choose('shift');
      expect(state.lab.scenario.status).toBe('active');
      expect(state.lab.incidentChains.heat.stage).toBe('recovery');
      await choose('page:ledger');
      state = await choose('shift');
      expect(state.lab.scenario.status).toBe('success');
      expect(state.lab.incidents).toBe(0);
      expect(state.lab.incidentChains.heat.stage).toBe('clear');
      expect(state.lab.cash).toBeGreaterThan(0);
    },
  },
] as const;

for (const route of NEON_CAMPAIGN_ROUTES) {
  test(`fresh ${route.name} strategy reaches its solvent ending through controller menus`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      const tools = new Map();
      (window as any).labTools = tools;
      Object.defineProperty(document, 'modelContext', {
        configurable: true,
        value: {
          registerTool: (tool: any) => tools.set(tool.name, tool),
          unregisterTool: (name: string) => tools.delete(name),
        },
      });
    });
    await page.goto('/neon-covenant/');
    await expect
      .poll(() => page.evaluate(() => (window as any).labTools.has('neon_act')))
      .toBe(true);
    const observe = async () =>
      page.evaluate(
        () =>
          JSON.parse(
            (window as any).labTools.get('neon_observe').execute().content[0]
              .text
          ).state
      );
    const act = async (actions: string[]) =>
      page.evaluate(
        actions =>
          JSON.parse(
            (window as any).labTools.get('neon_act').execute({ actions })
              .content[0].text
          ).state,
        actions
      );
    const choose = async (command: string) => {
      const selection = await page.evaluate(async command => {
        const state = JSON.parse(
          (window as any).labTools.get('neon_observe').execute().content[0].text
        ).state;
        const { labEntries } = await import(
          '/core/browser/game/neon-covenant/controls.js'
        );
        return {
          current: state.menu.selected,
          target: labEntries(state).findIndex(
            (entry: string[]) => entry[1] === command
          ),
          count: labEntries(state).length,
        };
      }, command);
      expect(selection.target, command).toBeGreaterThanOrEqual(0);
      const forward =
        (selection.target - selection.current + selection.count) %
        selection.count;
      const backward =
        (selection.current - selection.target + selection.count) %
        selection.count;
      const distance = Math.min(forward, backward);
      const direction = forward <= backward ? 'down' : 'up';
      return act([...Array(distance).fill(direction), 'a']);
    };
    const openPage = async (name: string) => {
      let state = await observe();
      if (state.dialogue) state = await act(['b']);
      if (state.menu?.page !== 'main') {
        if (state.menu) await act(['x']);
        await act(['x']);
      }
      await choose(`page:${name}`);
    };
    const chooseOnPage = async (name: string, command: string) => {
      await openPage(name);
      return choose(command);
    };
    const confirmReadableChoice = async () => {
      let state = await observe();
      for (
        let pageIndex = 0;
        pageIndex < 40 && !state.dialogue.choices.length;
        pageIndex++
      )
        state = await act(['a']);
      expect(state.dialogue.choices.length).toBeGreaterThan(0);
      return act(['a']);
    };
    const executeOrder = async (command: string) => {
      if (command === 'cooling') return chooseOnPage('infrastructure', command);
      if (command.startsWith('focus:'))
        return chooseOnPage('research', command);
      if (command.startsWith('promise:')) {
        const id = command.slice(8);
        await chooseOnPage('relationships', `page:relationship:${id}`);
        return choose(command);
      }
      if (command.startsWith('configure:')) {
        const [, axis, value] = command.split(':');
        await chooseOnPage('research', 'page:program');
        await choose(`page:setting:${axis}`);
        await choose(`setting:${axis}:${value}`);
        return confirmReadableChoice();
      }
      if (command.startsWith('arc:consult:')) {
        await chooseOnPage('relationships', 'page:relationship:mae');
        return choose(command);
      }
      if (command.startsWith('contract:')) {
        const [, partner, terms] = command.split(':');
        await chooseOnPage('contracts', `page:contract:${partner}`);
        await choose(`contract-offer:${partner}:${terms}`);
        return confirmReadableChoice();
      }
      if (command.startsWith('test:probe:')) {
        const id = command.slice(11);
        await chooseOnPage('research', 'page:tests');
        await choose(`page:testcase:${id}`);
        const tested = await choose(command);
        await choose('page:tests');
        return tested;
      }
      if (command === 'deploy') return chooseOnPage('research', command);
      if (command.startsWith('assign:')) {
        const [, id, role] = command.split(':');
        await chooseOnPage('recruitment', `page:employee:${id}`);
        return choose(`assign:${id}:${role}`);
      }
      if (command.startsWith('service:maintain:')) {
        const project = command.split(':')[2];
        await chooseOnPage('operations', `page:deployment:${project}`);
        return choose(command);
      }
      throw new Error(`No authored menu path for ${command}`);
    };
    const settleShift = async () => {
      await chooseOnPage('ledger', 'shift');
      const state = await observe();
      if (!state.lab.outcome) await act(['x']);
      return state;
    };

    await act(['b']);
    await act(['x']);
    await executeOrder('cooling');
    await executeOrder(`focus:${route.project}`);
    for (const order of route.orders) await executeOrder(order);
    await executeOrder(route.contract);

    let state = await observe();
    let released = false;
    for (let shift = 1; shift <= 28 && !state.lab.outcome; shift++) {
      const target = { atlas: 38, ghost: 64, lumen: 48 }[route.project];
      if (!released && state.lab.research[route.project] >= target) {
        for (const probe of ['reliability', 'rights', 'oversight'])
          await executeOrder(`test:probe:${probe}`);
        state = await executeOrder('deploy');
        released = state.lab.deployed.includes(route.project);
      }
      if (released && shift >= 12)
        for (const employee of state.lab.employees.filter(
          (person: Record<string, any>) => person.role === 'research'
        ))
          await executeOrder(`assign:${employee.id}:service`);
      state = await observe();
      if (released && state.lab.deployments[route.project].maintenance < 78)
        state = await executeOrder(`service:maintain:${route.project}`);
      state = await settleShift();
    }

    expect(state.world.day).toBe(29);
    expect(state.lab.outcome).toBe('independent');
    expect(state.lab.cash).toBeGreaterThan(state.lab.debt);
    expect(state.lab.incidents).toBe(0);
    expect(state.lab.deployed).toContain(route.project);
    expect(state.lab.fulfilled).toContain(route.contract.split(':')[1]);
    expect(state.lab.expired).toEqual([]);
    expect(state.lab.stakeholderStanding[route.standing]).toBeGreaterThan(
      route.minimumStanding
    );
    if (route.promise)
      expect(state.lab.relationships[route.promise].stage).toBe('fulfilled');
    expect(await labSaveIsValid(page)).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}

function endingSave(outcome: (typeof RESOLUTIONS)[number][0]) {
  let state = createNeonState();
  const lab = state.lab;
  lab.cash = outcome === 'insolvent' ? -100 : 1000;
  lab.debt = outcome === 'acquired' ? 2000 : 0;
  lab.trust = outcome === 'gilded-cage' ? 10 : 50;
  lab.deployed = ['independent', 'city-covenant'].includes(outcome)
    ? outcome === 'city-covenant'
      ? ['atlas', 'lumen']
      : ['atlas']
    : [];
  lab.deployments = createDeployments(lab);
  if (outcome === 'city-covenant') {
    lab.cash = 1000;
    lab.trust = 80;
    lab.compute = 32;
    lab.cooling = 32;
    state = manageLab(state, 'assign:ada:service');
    state = manageLab(state, 'assign:jun:service');
    const mae = state.lab.relationships.mae;
    state.lab.promises = ['mae'];
    mae.stage = 'fulfilled';
    mae.fulfillments = 1;
    mae.streak = 1;
    mae.events = [
      { type: 'accepted', day: 26 },
      { type: 'fulfilled', day: 27 },
    ];
    state.lab.commitmentPolicies.consultations = Object.fromEntries(
      ['atlas', 'lumen'].map(id => [
        id,
        {
          oversight: state.lab.programs[id].settings.oversight,
          specialization: state.lab.programs[id].settings.specialization,
          data: state.lab.data,
        },
      ])
    );
  }
  state.world.day = 28;
  state.lab.campaignAct = createCampaignAct(28);
  state.dialogue = null;
  state.menu = null;
  return JSON.stringify({
    game: 'neon-covenant',
    version: 2,
    slot: 0,
    savedAt: '2026-10-05T00:00:00.000Z',
    state,
  });
}

for (const embedded of [false, true]) {
  test(`scenario launch discloses slot replacement and saves its objective in ${embedded ? 'embedded' : 'standalone'} play`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(embedded ? '/' : '/neon-covenant/', {
      waitUntil: 'domcontentloaded',
    });
    if (embedded) {
      const toy = page.locator('#NEON1');
      await toy.scrollIntoViewIfNeeded();
      await expect(
        toy.getByRole('button', { name: 'Submit', exact: true })
      ).toBeEnabled();
    }
    if (embedded) await tap(page, 'x', true);
    else {
      await expect.poll(() => labState(page)).toBeTruthy();
      await tap(page, 'x');
    }
    await expect.poll(() => labState(page)).toBeTruthy();
    await selectPersonnelRow(page, 'page:scenarios', embedded);
    expect((await labState(page)).world.day).toBe(1);
    await selectPersonnelRow(page, 'scenario:brief:clinicLaunch', embedded);
    const briefing = await labState(page);
    expect(briefing.dialogue.lines[0].text).toContain(
      'currently selected save slot'
    );
    expect(briefing.dialogue.choices[0].label).toBe(
      'Replace this slot and begin'
    );
    expect(briefing.lab.scenario).toBeUndefined();
    await tap(page, 'a', embedded);
    const started = await labState(page);
    expect(started.lab.scenario.id).toBe('clinicLaunch');
    expect(started.dialogue.lines[0].text).toContain('Atlas pilot 20');
    expect(started.world.day).toBe(1);
    expect(await labSaveIsValid(page)).toBe(true);
    expect(errors).toEqual([]);
  });
}

for (const embedded of [false, true]) {
  for (const scenario of SCENARIO_LAUNCHES) {
    test(`${scenario.id} reaches its authored success through controller menus in ${embedded ? 'embedded' : 'standalone'} play`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(embedded ? '/' : '/neon-covenant/', {
        waitUntil: 'domcontentloaded',
      });
      if (embedded) {
        const toy = page.locator('#NEON1');
        await toy.scrollIntoViewIfNeeded();
        await expect(
          toy.getByRole('button', { name: 'Submit', exact: true })
        ).toBeEnabled();
        await tap(page, 'x', true);
      } else {
        await expect.poll(() => labState(page)).toBeTruthy();
        await tap(page, 'x');
      }
      await selectPersonnelRow(page, 'page:scenarios', embedded);
      await selectPersonnelRow(page, `scenario:brief:${scenario.id}`, embedded);
      const briefing = await labState(page);
      expect(briefing.dialogue.choices[0].label).toBe(
        'Replace this slot and begin'
      );
      expect(briefing.lab.scenario).toBeUndefined();
      await tap(page, 'a', embedded);

      const started = await labState(page);
      expect(started.world.day).toBe(1);
      expect(started.lab.scenario).toMatchObject({
        id: scenario.id,
        status: 'active',
        settled: 0,
        objective: scenario.objective,
      });
      scenario.starts(started);
      if (started.dialogue) {
        await tap(page, 'a', embedded);
        await tap(page, 'a', embedded);
      }
      await scenario.finish(async command => {
        let current = await labState(page);
        for (let index = 0; index < 12 && current.dialogue; index++) {
          await tap(page, 'a', embedded);
          current = await labState(page);
        }
        if (!current.menu) {
          await tap(page, 'x', embedded);
          current = await labState(page);
        }
        const hasCommand = await page.evaluate(async command => {
          const saved = JSON.parse(
            localStorage.getItem('permanentData') || '{}'
          )['neon-covenant-saves-v2'];
          const state = JSON.parse(saved.slots[saved.activeSlot ?? 0]).state;
          const { labEntries } = await import(
            '/core/browser/game/neon-covenant/controls.js'
          );
          return labEntries(state).some(
            (entry: string[]) => entry[1] === command
          );
        }, command);
        if (!hasCommand && current.menu?.page !== 'main')
          await tap(page, 'x', embedded);
        await selectPersonnelRow(page, command, embedded);
        return labState(page);
      }, started);
      const completed = await labState(page);
      expect(completed.lab.scenario.status).toBe('success');
      expect(completed.lab.scenario.settled).toBeLessThanOrEqual(
        scenario.deadline
      );
      expect(completed.lab.cash).toBeGreaterThan(0);
      expect(await labSaveIsValid(page)).toBe(true);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        )
      ).toBe(true);
      expect(errors).toEqual([]);
    });
  }
}

for (const embedded of [false, true]) {
  test(`emergency runway terms and settlement window work in ${embedded ? 'embedded' : 'standalone'} play`, async ({
    page,
  }) => {
    await page.goto(embedded ? '/' : '/neon-covenant/', {
      waitUntil: 'domcontentloaded',
    });
    const state = await page.evaluate(async () => {
      const { createNeonState } = await import(
        '/core/browser/game/neon-covenant/simulation.js'
      );
      const campaign = createNeonState();
      campaign.dialogue = null;
      campaign.menu = null;
      campaign.world.day = 4;
      campaign.lab.cash = -20;
      campaign.lab.distress = {
        status: 'open',
        openedShift: 4,
        shiftsRemaining: 2,
      };
      const data = JSON.parse(localStorage.getItem('permanentData') || '{}');
      data['neon-covenant-saves-v2'] = {
        activeSlot: 0,
        slots: {
          0: JSON.stringify({
            game: 'neon-covenant',
            version: 2,
            slot: 0,
            savedAt: '1970-01-01T00:00:00.000Z',
            state: campaign,
          }),
        },
      };
      return JSON.stringify(data);
    });
    await page.addInitScript(saved => {
      localStorage.setItem('permanentData', saved);
    }, state);
    await page.reload({ waitUntil: 'domcontentloaded' });
    if (embedded) {
      const toy = page.locator('#NEON1');
      await toy.scrollIntoViewIfNeeded();
      await expect(
        toy.getByRole('button', { name: 'Submit', exact: true })
      ).toBeEnabled();
    }
    const inspect = async () =>
      page.evaluate(async () => {
        const data = JSON.parse(localStorage.getItem('permanentData') || '{}')[
          'neon-covenant-saves-v2'
        ];
        return JSON.parse(data.slots[0]).state;
      });
    await expect
      .poll(async () => (await inspect()).lab.distress.status)
      .toBe('open');
    await tap(page, 'x', embedded);
    await selectPersonnelRow(page, 'page:distress', embedded);
    expect((await inspect()).menu.page).toBe('distress');
    await selectPersonnelRow(page, 'rescue-offer:heliosBridge', embedded);
    for (let index = 0; index < 12; index++) {
      const stateNow = await inspect();
      if (stateNow.dialogue?.choices?.length) break;
      await tap(page, 'a', embedded);
    }
    expect((await inspect()).dialogue.choices[0].command).toBe(
      'rescue:heliosBridge'
    );
    await tap(page, 'a', embedded);
    expect((await inspect()).lab.rescueFinancing).toEqual({
      id: 'heliosBridge',
      signedShift: 4,
    });
    expect((await inspect()).lab.cash).toBe(40);
    expect((await inspect()).lab.debt).toBe(204);
    expect((await inspect()).menu.page).toBe('distress');
  });
}

for (const embedded of [false, true]) {
  for (const [outcome, closing] of RESOLUTIONS) {
    test(`${outcome} resolution is settled from the controller in ${embedded ? 'embedded' : 'standalone'} play`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      const serialized = endingSave(outcome);
      const saved = JSON.parse(serialized);
      expect(validLabSave(saved.state)).toBe(true);
      await page.addInitScript(value => {
        localStorage.setItem(
          'permanentData',
          JSON.stringify({
            'neon-covenant-saves-v2': { activeSlot: 0, slots: [value] },
          })
        );
      }, serialized);
      await page.goto(embedded ? '/' : '/neon-covenant/', {
        waitUntil: 'domcontentloaded',
      });
      if (embedded) {
        const toy = page.locator('#NEON1');
        await toy.scrollIntoViewIfNeeded();
        await expect(
          toy.getByRole('button', { name: 'Submit', exact: true })
        ).toBeEnabled();
      }
      await expect
        .poll(async () => (await labState(page))?.world?.day)
        .toBe(28);
      await tap(page, 'x', embedded, embedded);
      await selectPersonnelRow(page, 'page:ledger', embedded);
      await selectPersonnelRow(page, 'shift', embedded);

      const resolved = await labState(page);
      expect(resolved.lab.outcome).toBe(outcome);
      expect(resolved.dialogue.actorId).toBe('resolution');
      expect(
        resolved.dialogue.lines
          .map((line: { text: string }) => line.text)
          .join(' ')
      ).toContain(closing);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth
        )
      ).toBe(true);
      expect(errors).toEqual([]);
    });
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
});

async function labState(page: Page) {
  return page.evaluate(() => {
    const saves = JSON.parse(localStorage.getItem('permanentData') || '{}')[
      'neon-covenant-saves-v2'
    ];
    return saves?.slots?.[saves.activeSlot ?? 0]
      ? JSON.parse(saves.slots[saves.activeSlot ?? 0]).state
      : null;
  });
}

async function labSaveIsValid(page: Page) {
  return page.evaluate(async () => {
    const root = JSON.parse(localStorage.getItem('permanentData') || '{}')[
      'neon-covenant-saves-v2'
    ];
    const state = JSON.parse(root.slots[root.activeSlot ?? 0]).state;
    const { validLabSave } = await import(
      '/core/browser/game/neon-covenant/neonCovenant.js'
    );
    return validLabSave(state);
  });
}

async function pressControl(
  page: Page,
  button: string,
  embedded = false,
  submitEmbedded = false
) {
  const key =
    {
      up: 'ArrowUp',
      down: 'ArrowDown',
      left: 'ArrowLeft',
      right: 'ArrowRight',
    }[button] || button;
  const control = embedded
    ? page.locator(`#NEON1 [data-key="${key}"]`)
    : page.locator(`[data-action="${button}"]`);
  if (embedded && submitEmbedded) {
    const automatic = page.locator('#NEON1 input[type="checkbox"]');
    if (await automatic.isChecked()) await automatic.uncheck();
    const input = page.locator('#NEON1 input[type="text"]');
    const submit = page
      .locator('#NEON1')
      .getByRole('button', { name: 'Submit', exact: true });
    await input.fill('{"actions":[]}');
    await submit.click();
    await input.fill(JSON.stringify({ actions: [button] }));
    await submit.click();
  } else if (test.info().project.name === 'phone') await control.tap();
  else if (embedded) await control.click();
  else await page.keyboard.press(key, { delay: 60 });
}

async function tap(
  page: Page,
  button: string,
  embedded = false,
  submitEmbedded = false
) {
  await pressControl(page, button, embedded, submitEmbedded);
  await page.waitForTimeout(280);
}

async function selectPersonnelRow(
  page: Page,
  command: string,
  embedded = false
) {
  if (!(await labState(page)).menu) await tap(page, 'x', embedded);
  const selection = await page.evaluate(async command => {
    const saves = JSON.parse(localStorage.getItem('permanentData') || '{}')[
      'neon-covenant-saves-v2'
    ];
    const state = JSON.parse(saves.slots[saves.activeSlot ?? 0]).state;
    const { labEntries } = await import(
      '/core/browser/game/neon-covenant/controls.js'
    );
    const entries = labEntries(state);
    return {
      current: state.menu.selected,
      page: state.menu.page,
      target: entries.findIndex((row: string[]) => row[1] === command),
      count: entries.length,
      commands: entries.map((row: string[]) => row[1]),
    };
  }, command);
  expect(selection.target, JSON.stringify(selection)).toBeGreaterThanOrEqual(0);
  const forward =
    (selection.target - selection.current + selection.count) % selection.count;
  const backward =
    (selection.current - selection.target + selection.count) % selection.count;
  const direction = forward <= backward ? 'down' : 'up';
  const step = direction === 'down' ? 1 : -1;
  for (let index = 1; index <= Math.min(forward, backward); index++) {
    if (!embedded) {
      await tap(page, direction);
      continue;
    }
    await pressControl(page, direction, embedded);
    const expected =
      (selection.current + step * index + selection.count) % selection.count;
    await expect
      .poll(async () => (await labState(page))?.menu?.selected)
      .toBe(expected);
  }
  await tap(page, 'a', embedded);
}

async function openForecast(page: Page, embedded: boolean) {
  await page.goto(embedded ? '/' : '/neon-covenant/', {
    waitUntil: 'domcontentloaded',
  });
  if (embedded) {
    const toy = page.locator('#NEON1');
    await toy.scrollIntoViewIfNeeded();
    await expect(
      toy.getByRole('button', { name: 'Submit', exact: true })
    ).toBeEnabled();
  }
  await tap(page, 'b', embedded);
  await expect
    .poll(async () => (await labState(page))?.lab?.rulesVersion)
    .toBe(11);
  await tap(page, 'a', embedded);
  await selectPersonnelRow(page, 'page:forecast', embedded);
  return labState(page);
}

async function openSableCases(page: Page, embedded: boolean) {
  await page.goto(embedded ? '/' : '/neon-covenant/', {
    waitUntil: 'domcontentloaded',
  });
  if (embedded) {
    await page.locator('#NEON1').scrollIntoViewIfNeeded();
    await expect(
      page
        .locator('#NEON1')
        .getByRole('button', { name: 'Submit', exact: true })
    ).toBeEnabled();
  }
  await tap(page, 'b', embedded);
  await expect
    .poll(async () => (await labState(page))?.lab?.rulesVersion)
    .toBe(11);
  await tap(page, 'a', embedded);
  await selectPersonnelRow(page, 'shift', embedded);
  await tap(page, 'b', embedded);
  await selectPersonnelRow(page, 'page:research', embedded);
  await selectPersonnelRow(page, 'page:tests', embedded);
  await selectPersonnelRow(page, 'page:testcase:reliability', embedded);
  return labState(page);
}

for (const embedded of [false, true]) {
  test(
    'Ion infrastructure preview and confirmation ' +
      (embedded ? 'embedded' : 'standalone'),
    async ({ page }) => {
      await page.goto(embedded ? '/' : '/neon-covenant/', {
        waitUntil: 'domcontentloaded',
      });
      if (embedded) {
        const toy = page.locator('#NEON1');
        await toy.scrollIntoViewIfNeeded();
        await expect(
          toy.getByRole('button', { name: 'Submit', exact: true })
        ).toBeEnabled();
      }
      await tap(page, 'b', embedded);
      await expect
        .poll(async () => (await labState(page))?.lab?.rulesVersion)
        .toBe(11);
      await tap(page, 'x', embedded);
      await selectPersonnelRow(page, 'page:infrastructure', embedded);
      await selectPersonnelRow(page, 'infra-choice:leased', embedded);
      const preview = await labState(page);
      expect(preview.dialogue.actorId).toBe('ion');
      expect(preview.lab.infrastructure.leased).toBe(0);
      expect(preview.lab.cash).toBe(180);
      expect(preview.lab.decisions).toBe(6);
      for (
        let pageIndex = 0;
        pageIndex < 12 && !preview.dialogue.choices.length;
        pageIndex++
      ) {
        await tap(page, 'a', embedded);
        Object.assign(preview, await labState(page));
      }
      expect(preview.dialogue.choices[0].command).toBe('infra:leased');
      await tap(page, 'a', embedded);
      const installed = await labState(page);
      expect(installed.lab.infrastructure.leased).toBe(1);
      expect(installed.lab.compute).toBe(12);
      expect(installed.lab.cash).toBe(172);
      expect(installed.lab.decisions).toBe(5);
      expect(installed.world.day).toBe(1);
      expect(installed.presentation.forecast.closingCash).toBe(
        172 +
          installed.presentation.forecast.income -
          12 -
          installed.presentation.forecast.power -
          installed.presentation.forecast.hosting -
          installed.presentation.forecast.infrastructure
      );
      const pixels = await page.evaluate(
        selector =>
          document
            .querySelector<HTMLCanvasElement>(selector)!
            .toDataURL('image/png'),
        embedded ? '#NEON1 canvas' : '#game-screen'
      );
      await writeFile(
        `.tmp/neon-infrastructure-${embedded ? 'embedded' : 'standalone'}-${test.info().project.name}.png`,
        Buffer.from(pixels.split(',')[1], 'base64')
      );
    }
  );

  test(`earned authorship protections have real costs in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    await page.goto('/neon-covenant/');
    const raw = await page.evaluate(async () => {
      const { createNeonState, stepNeon } = await import(
        '/core/browser/game/neon-covenant/simulation.js'
      );
      const { labEntries } = await import(
        '/core/browser/game/neon-covenant/controls.js'
      );
      let state = createNeonState();
      const press = (button: string) => {
        state = stepNeon(stepNeon(state, []), [button]);
      };
      const choose = (command: string) => {
        const target = labEntries(state).findIndex(
          (row: string[]) => row[1] === command
        );
        if (target < 0)
          throw new Error(`Missing authored controller row ${command}`);
        while (state.menu.selected !== target) press('down');
        press('a');
      };
      press('b');
      press('x');
      choose('page:relationships');
      choose('page:relationship:ada');
      choose('promise:ada');
      for (let shift = 0; shift < 2; shift++) {
        press(shift === 0 ? 'x' : 'b');
        choose('page:ledger');
        choose('shift');
      }
      press('b');
      choose('page:relationships');
      choose('page:relationship:ada');
      state = stepNeon(state, []);
      return JSON.stringify({ game: 'neon-covenant', version: 2, state });
    });
    await page.addInitScript(
      raw =>
        localStorage.setItem(
          'permanentData',
          JSON.stringify({
            'neon-covenant-saves-v2': { activeSlot: 0, slots: { 0: raw } },
          })
        ),
      raw
    );
    await page.goto(embedded ? '/' : '/neon-covenant/');
    if (embedded) {
      await page.locator('#NEON1').scrollIntoViewIfNeeded();
      await expect(
        page
          .locator('#NEON1')
          .getByRole('button', { name: 'Submit', exact: true })
      ).toBeEnabled();
    }
    const earned = await labState(page);
    expect(earned.lab.relationships.ada.fulfillments).toBe(1);
    await selectPersonnelRow(page, 'arc:protect:ada', embedded);
    const changed = await labState(page);
    expect(changed.lab.cash).toBe(earned.lab.cash - 8);
    expect(changed.lab.decisions).toBe(5);
    expect(changed.lab.commitmentPolicies.attribution).toBe(true);
    expect(changed.menu.page).toBe('relationship:ada');
    const pixels = await page.evaluate(
      selector =>
        document
          .querySelector<HTMLCanvasElement>(selector)!
          .toDataURL('image/png'),
      embedded ? '#NEON1 canvas' : '#game-screen'
    );
    await writeFile(
      `.tmp/neon-relationship-policy-${test.info().project.name}-${embedded ? 'embedded' : 'standalone'}.png`,
      Buffer.from(pixels.split(',')[1], 'base64')
    );
  });
  test(`personal story inspection is free and cancellable in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    await page.goto(embedded ? '/' : '/neon-covenant/');
    if (embedded) {
      await page.locator('#NEON1').scrollIntoViewIfNeeded();
      await expect(
        page
          .locator('#NEON1')
          .getByRole('button', { name: 'Submit', exact: true })
      ).toBeEnabled();
    }
    await tap(page, 'b', embedded);
    if (embedded)
      await expect
        .poll(async () => (await labState(page))?.dialogue)
        .toBeNull();
    await tap(page, 'x', embedded);
    await selectPersonnelRow(page, 'page:relationships', embedded);
    await selectPersonnelRow(page, 'page:relationship:ada', embedded);
    const original = await labState(page);
    await selectPersonnelRow(page, 'arc-story:ada', embedded);
    expect((await labState(page)).dialogue.actorId).toBe('ada');
    await tap(page, 'a', embedded);
    await tap(page, 'a', embedded);
    expect((await labState(page)).lab).toEqual(original.lab);
    expect((await labState(page)).world.day).toBe(1);
    await tap(page, 'b', embedded);
    expect((await labState(page)).dialogue).toBeNull();
  });
  test(`contract packages are inspected and signed through the handheld in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(embedded ? '/' : '/neon-covenant/', {
      waitUntil: 'domcontentloaded',
    });
    if (embedded) {
      await page.locator('#NEON1').scrollIntoViewIfNeeded();
      await expect(
        page
          .locator('#NEON1')
          .getByRole('button', { name: 'Submit', exact: true })
      ).toBeEnabled();
    }
    await tap(page, 'b', embedded);
    if (embedded)
      await expect
        .poll(async () => (await labState(page))?.dialogue)
        .toBeNull();
    await tap(page, 'x', embedded);
    await selectPersonnelRow(page, 'page:relationships', embedded);
    await selectPersonnelRow(page, 'page:relationship:mae', embedded);
    await selectPersonnelRow(page, 'promise:mae', embedded);
    await tap(page, 'x', embedded);
    const before = await labState(page);
    await selectPersonnelRow(page, 'page:contracts', embedded);
    await selectPersonnelRow(page, 'page:contract:clinic', embedded);
    await selectPersonnelRow(page, 'contract-offer:clinic:community', embedded);
    const preview = await labState(page);
    if (embedded) {
      expect(await labSaveIsValid(page)).toBe(true);
    }
    expect(preview.dialogue.actorId).toBe('contract');
    expect(preview.dialogue.index).toBe(0);
    expect(
      preview.dialogue.lines.map((line: any) => line.text).join(' ')
    ).toContain('Attribution is contractually protected');
    expect(preview.lab.cash).toBe(before.lab.cash);
    expect(preview.lab.decisions).toBe(before.lab.decisions);
    await tap(page, 'a', embedded);
    await expect
      .poll(async () => (await labState(page))?.dialogue?.index)
      .toBe(1);
    await expect
      .poll(async () => (await labState(page))?.dialogue?.actorId)
      .toBe('contract');
    if (embedded) expect(await labSaveIsValid(page)).toBe(true);
    await tap(page, 'a', embedded);
    await expect.poll(async () => (await labState(page))?.dialogue).toBeNull();
    await expect
      .poll(async () => (await labState(page))?.lab?.contractTerms?.clinic)
      .toBe('community');
    const signed = await labState(page);
    expect(signed.lab.contractTerms.clinic).toBe('community');
    expect(signed.lab.cash).toBe(before.lab.cash + 20);
    expect(signed.lab.decisions).toBe(before.lab.decisions - 1);
    expect(signed.lab.commitmentPolicies.attribution).toBe(true);
    expect(signed.lab.stakeholderStanding.clinic).toBe(
      before.lab.stakeholderStanding.clinic + 8
    );
    expect(signed.world.day).toBe(before.world.day);
    await tap(page, 'b', embedded);
    await selectPersonnelRow(page, 'page:stakeholders', embedded);
    expect((await labState(page)).presentation.menuRows.join(' ')).toContain(
      'WHO THE LAB AFFECTS'
    );
    expect(errors).toEqual([]);
    const pixels = await page.evaluate(
      selector =>
        document
          .querySelector<HTMLCanvasElement>(selector)!
          .toDataURL('image/png'),
      embedded ? '#NEON1 canvas' : '#game-screen'
    );
    await writeFile(
      `.tmp/neon-contracts-${embedded ? 'embedded' : 'standalone'}-${test.info().project.name}.png`,
      Buffer.from(pixels.split(',')[1], 'base64')
    );
  });
  test(`personal commitments earn trust through actual shifts in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(embedded ? '/' : '/neon-covenant/');
    if (embedded) {
      await page.locator('#NEON1').scrollIntoViewIfNeeded();
      await expect(
        page
          .locator('#NEON1')
          .getByRole('button', { name: 'Submit', exact: true })
      ).toBeEnabled();
    }
    await tap(page, 'b', embedded);
    await tap(page, 'x', embedded);
    await selectPersonnelRow(page, 'page:relationships', embedded);
    await selectPersonnelRow(page, 'page:relationship:ada', embedded);
    const original = await labState(page);
    expect(original.lab.rulesVersion).toBe(10);
    await selectPersonnelRow(page, 'promise:ada', embedded);
    const accepted = await labState(page);
    expect(accepted.lab.relationships.ada.stage).toBe('active');
    expect(accepted.lab.relationships.ada.fulfillments).toBe(0);
    expect(accepted.lab.morale).toBe(original.lab.morale);
    expect(accepted.lab.decisions).toBe(5);
    for (let shift = 0; shift < 2; shift++) {
      await tap(page, shift === 0 ? 'x' : 'b', embedded);
      await selectPersonnelRow(page, 'page:ledger', embedded);
      await selectPersonnelRow(page, 'shift', embedded);
    }
    const earned = await labState(page);
    expect(earned.world.day).toBe(3);
    expect(earned.lab.relationships.ada).toMatchObject({
      stage: 'fulfilled',
      score: 8,
      fulfillments: 1,
    });
    await page.screenshot({
      path: `.tmp/neon-relationships-${test.info().project.name}-${embedded ? 'embedded' : 'standalone'}.png`,
    });
    await page.reload();
    await expect
      .poll(async () => (await labState(page))?.lab?.relationships?.ada?.stage)
      .toBe('fulfilled');
    expect(
      (await labState(page)).lab.relationships.ada.events.map(
        (event: any) => event.type
      )
    ).toContain('fulfilled');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    expect(errors).toEqual([]);
  });

  test(`campaign act transitions and archive callbacks persist in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    await page.goto(embedded ? '/' : '/neon-covenant/', {
      waitUntil: 'domcontentloaded',
    });
    if (embedded) {
      await page.locator('#NEON1').scrollIntoViewIfNeeded();
      await expect(
        page
          .locator('#NEON1')
          .getByRole('button', { name: 'Submit', exact: true })
      ).toBeEnabled();
    }
    const raw = await page.evaluate(async () => {
      const { createNeonState } = await import(
        '/core/browser/game/neon-covenant/simulation.js'
      );
      const state = createNeonState();
      state.dialogue = null;
      state.menu = null;
      state.world.day = 6;
      state.lab.cash = 2000000;
      return JSON.stringify({
        game: 'neon-covenant',
        version: 2,
        slot: 0,
        state,
      });
    });
    await page.addInitScript(save => {
      const fixtureKey = 'neon-campaign-boundary-fixture-loaded';
      if (sessionStorage.getItem(fixtureKey)) return;
      localStorage.setItem(
        'permanentData',
        JSON.stringify({
          'neon-covenant-saves-v2': { slots: { 0: save }, activeSlot: 0 },
        })
      );
      sessionStorage.setItem(fixtureKey, 'true');
    }, raw);
    await page.reload({ waitUntil: 'domcontentloaded' });
    if (embedded) await page.locator('#NEON1').scrollIntoViewIfNeeded();
    await expect.poll(async () => (await labState(page))?.world?.day).toBe(6);
    await tap(page, 'x', embedded);
    await selectPersonnelRow(page, 'page:campaign', embedded);
    expect((await labState(page)).presentation.menuRows.join(' ')).toContain(
      'ACT / KEEP THE LIGHTS'
    );
    await selectPersonnelRow(page, 'campaign-story:act', embedded);
    expect((await labState(page)).dialogue.lines[0].text).toContain(
      'The old director left no handover'
    );
    await tap(page, 'b', embedded);
    await tap(page, 'x', embedded);
    await selectPersonnelRow(page, 'page:ledger', embedded);
    await selectPersonnelRow(page, 'shift', embedded);
    const transition = await labState(page);
    expect(transition.world.day).toBe(7);
    expect(transition.lab.campaignAct).toEqual({
      id: 'launch',
      enteredShift: 7,
    });
    expect(await labSaveIsValid(page)).toBe(true);
    expect(transition.lab.report.join(' ')).toContain('ACT FIRST PUBLIC USE');
    await page.reload({ waitUntil: 'domcontentloaded' });
    const restored = await labState(page);
    expect(restored.lab.campaignAct).toEqual({ id: 'launch', enteredShift: 7 });
    expect(restored.world.day).toBe(7);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
  });

  for (const boundary of [14, 22])
    test(`campaign act boundary ${boundary - 1}/${boundary} persists in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(embedded ? '/' : '/neon-covenant/', {
        waitUntil: 'domcontentloaded',
      });
      if (embedded) {
        const toy = page.locator('#NEON1');
        await toy.scrollIntoViewIfNeeded();
        await expect(
          toy.getByRole('button', { name: 'Submit', exact: true })
        ).toBeEnabled();
      }
      const raw = await page.evaluate(async boundary => {
        const [{ createNeonState }, { createCampaignAct }] = await Promise.all([
          import('/core/browser/game/neon-covenant/simulation.js'),
          import('/logic/core/browser/game/neon-covenant/campaign.js'),
        ]);
        const state = createNeonState();
        state.dialogue = null;
        state.menu = null;
        state.world.day = boundary - 1;
        state.lab.campaignAct = createCampaignAct(state.world.day);
        state.lab.cash = 2000000;
        return JSON.stringify({
          game: 'neon-covenant',
          version: 2,
          slot: 0,
          state,
        });
      }, boundary);
      await page.addInitScript(save => {
        const fixtureKey = 'neon-campaign-boundary-fixture-loaded';
        if (sessionStorage.getItem(fixtureKey)) return;
        localStorage.setItem(
          'permanentData',
          JSON.stringify({
            'neon-covenant-saves-v2': { slots: { 0: save }, activeSlot: 0 },
          })
        );
        sessionStorage.setItem(fixtureKey, 'true');
      }, raw);
      await page.reload({ waitUntil: 'domcontentloaded' });
      if (embedded) await page.locator('#NEON1').scrollIntoViewIfNeeded();
      await expect
        .poll(async () => (await labState(page))?.world?.day)
        .toBe(boundary - 1);
      await tap(page, 'b', embedded);
      await expect
        .poll(async () => (await labState(page))?.menu?.page)
        .toBe('ledger');
      await selectPersonnelRow(page, 'shift', embedded);
      const settled = await labState(page);
      const expectedAct = {
        id: boundary === 14 ? 'expansion' : 'ownership',
        enteredShift: boundary,
      };
      expect(settled.world.day).toBe(boundary);
      expect(settled.lab.campaignAct).toEqual(expectedAct);
      expect(settled.lab.report.join(' ')).toContain(
        boundary === 14
          ? 'ACT THE NEIGHBORHOOD HEATS UP'
          : 'ACT WHO KEEPS THE KEYS?'
      );
      expect(await labSaveIsValid(page)).toBe(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      const restored = await labState(page);
      expect(restored.world.day).toBe(boundary);
      expect(restored.lab.campaignAct).toEqual(expectedAct);
      expect(errors).toEqual([]);
    });
}

for (const embedded of [false, true]) {
  test(`tactical evaluation rejects a premature patch without spending in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const before = await openSableCases(page, embedded);
    await selectPersonnelRow(page, 'test:probe:reliability', embedded);
    const finding = (await labState(page)).lab;
    expect(finding.evaluations.atlas.reliability.status).toBe('finding');
    await selectPersonnelRow(page, 'test:fix:reliability', embedded);
    const state = await labState(page);
    expect(state.lab).toEqual(finding);
    expect(state.world.day).toBe(before.world.day);
    expect(state.toast).toContain('Investigate a current finding');
    expect(errors).toEqual([]);
  });

  test(`tactical evaluation case inspection is free and modal in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const before = await openSableCases(page, embedded);
    await selectPersonnelRow(page, 'case:reliability', embedded);
    const state = await labState(page);
    expect(state.lab).toEqual(before.lab);
    expect(state.world.day).toBe(before.world.day);
    expect(state.menu).toBeNull();
    expect(state.dialogue.actorId).toBe('sable');
    const text = state.dialogue.lines.map((line: any) => line.text).join(' ');
    expect(text).toContain('feverish child');
    expect(text).toContain('Known unpatched result: finding');
    expect(text).toContain('Probe 2k/2 capacity');
    expect(
      await page.evaluate(async () => {
        const saves = JSON.parse(localStorage.getItem('permanentData')!)[
          'neon-covenant-saves-v2'
        ];
        const state = JSON.parse(saves.slots[saves.activeSlot ?? 0]).state;
        const { wrapDialogueText } = await import(
          '/logic/core/browser/game/mosslight-valley/dialogueRows.js'
        );
        return state.dialogue.lines.every(
          (line: any) => wrapDialogueText(line.text, 140).length <= 6
        );
      })
    ).toBe(true);
    await page.screenshot({
      path: `.tmp/neon-evaluation-case-${embedded ? 'embedded' : 'standalone'}-${test.info().project.name}.png`,
    });
    await tap(page, 'b', embedded);
    expect((await labState(page)).dialogue).toBeNull();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    expect(errors).toEqual([]);
  });

  test(`tactical evaluation finding requires investigation repair and fresh capacity in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const before = await openSableCases(page, embedded);
    await selectPersonnelRow(page, 'test:probe:reliability', embedded);
    let state = await labState(page);
    expect(state.lab.evaluations.atlas.reliability.status).toBe('finding');
    expect(state.menu.page).toBe('testcase:reliability');
    await selectPersonnelRow(page, 'test:investigate:reliability', embedded);
    expect(
      (await labState(page)).lab.evaluations.atlas.reliability.status
    ).toBe('investigated');
    await selectPersonnelRow(page, 'test:fix:reliability', embedded);
    state = await labState(page);
    expect(state.lab.evaluations.atlas.reliability.status).toBe('retest');
    expect(state.lab.testingBudget).toBe(0);
    expect(state.presentation.menuRows[1]).toContain('TEST 0/6');
    expect(state.presentation.menuRows[3]).toContain('› Read case');
    expect(state.lab.decisions).toBe(before.lab.decisions - 3);
    expect(state.lab.cash).toBe(before.lab.cash - 8);
    const repaired = state.lab;
    await selectPersonnelRow(page, 'test:probe:reliability', embedded);
    state = await labState(page);
    expect(state.lab).toEqual(repaired);
    expect(state.toast).toContain('testing capacity');
    expect(state.lab.evaluated.atlas).toBe(0);
    expect(state.lab.deployed).toEqual([]);
    expect(state.world.day).toBe(before.world.day);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    expect(errors).toEqual([]);
    await page.screenshot({
      path: `.tmp/neon-evaluation-finding-${embedded ? 'embedded' : 'standalone'}-${test.info().project.name}.png`,
    });
  });
}

for (const embedded of [false, true]) {
  for (const repair of [false, true]) {
    test(`first shift cooling ${repair ? 'repair' : 'decline'} uses real rules in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(embedded ? '/' : '/neon-covenant/', {
        waitUntil: 'domcontentloaded',
      });
      if (embedded) {
        await page.locator('#NEON1').scrollIntoViewIfNeeded();
        await expect(
          page
            .locator('#NEON1')
            .getByRole('button', { name: 'Submit', exact: true })
        ).toBeEnabled();
      }
      await tap(page, 'b', embedded);
      await tap(page, 'x', embedded);
      await tap(page, 'up', embedded);
      await tap(page, 'a', embedded);
      expect((await labState(page)).menu.page).toBe('orientation');
      await tap(page, 'a', embedded);
      expect((await labState(page)).lab.cash).toBe(208);
      if (!repair) await tap(page, 'down', embedded);
      await tap(page, 'a', embedded);
      let state = await labState(page);
      expect(state.lab.cooling).toBe(repair ? 8 : 4);
      expect(state.lab.decisions).toBe(repair ? 4 : 5);
      await selectPersonnelRow(page, 'lesson:decline', embedded);
      await tap(page, 'a', embedded);
      state = await labState(page);
      expect(state.dialogue.actorId).toBe('forecast');
      expect(state.lab.firstShiftGuide).toBe(4);
      const projected = state.presentation.forecast;
      expect(state.world.day).toBe(1);
      await tap(page, 'b', embedded);
      await tap(page, 'x', embedded);
      await tap(page, 'up', embedded);
      await tap(page, 'a', embedded);
      await tap(page, 'a', embedded);
      state = await labState(page);
      expect(state.world.day).toBe(2);
      expect(state.lab.cash).toBe(projected.closingCash);
      expect(state.lab.research.atlas).toBe(repair ? 7 : 5);
      expect(state.lab.deployed).toEqual([]);
      expect(errors).toEqual([]);
      await page.screenshot({
        path: `.tmp/neon-first-shift-${repair ? 'repair' : 'decline'}-${embedded ? 'embedded' : 'standalone'}-${test.info().project.name}.png`,
      });
    });
  }
  test(`forecast previews are free, readable and exact in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const opening = await openForecast(page, embedded);
    const projected = opening.presentation.forecast;
    expect(projected.closingCash).toBe(170);
    expect(projected.bottleneck.kind).toBe('cooling');
    await selectPersonnelRow(page, 'preview-shift', embedded);
    let state = await labState(page);
    expect(state.dialogue.actorId).toBe('forecast');
    expect(
      state.dialogue.lines.map((line: any) => line.text).join(' ')
    ).toContain('Closing cash 170k');
    expect(state.lab).toEqual(opening.lab);
    expect(state.world.day).toBe(opening.world.day);
    expect(
      await page.evaluate(async () => {
        const saves = JSON.parse(localStorage.getItem('permanentData')!)[
          'neon-covenant-saves-v2'
        ];
        const state = JSON.parse(saves.slots[saves.activeSlot ?? 0]).state;
        const { wrapDialogueText } = await import(
          '/logic/core/browser/game/mosslight-valley/dialogueRows.js'
        );
        return state.dialogue.lines.every(
          (line: any) => wrapDialogueText(line.text).length <= 6
        );
      })
    ).toBe(true);
    await page.screenshot({
      path: `.tmp/neon-forecast-${embedded ? 'embedded' : 'standalone'}-${test.info().project.name}.png`,
    });
    await tap(page, 'b', embedded);
    await tap(page, 'a', embedded);
    await tap(page, 'a', embedded);
    state = await labState(page);
    expect(state.lab.cash).toBe(projected.closingCash);
    expect(state.lab.research.atlas).toBe(projected.checkpoint);
    expect(state.lab.employees.map((person: any) => person.fatigue)).toEqual(
      projected.employees.map((person: any) => person.fatigue)
    );
    expect(state.world.day).toBe(2);
    expect(errors).toEqual([]);
  });

  test(`order comparisons do not spend cash or attention in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const opening = await openForecast(page, embedded);
    await selectPersonnelRow(page, 'page:comparisons', embedded);
    await selectPersonnelRow(page, 'preview:racks', embedded);
    const state = await labState(page);
    const text = state.dialogue.lines.map((line: any) => line.text).join(' ');
    expect(text).toContain('PREVIEW ONLY');
    expect(text).toContain('Cost 30k and 1 attention');
    expect(text).toContain('Research gain changes from 5 to 5');
    expect(text).toContain('Closing cash changes from 170k to 140k');
    expect(state.lab).toEqual(opening.lab);
    expect(state.world.day).toBe(1);
    expect(errors).toEqual([]);
  });
}

test('named staff are assignable and their readable concerns own controller input', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/neon-covenant/');
  await expect
    .poll(async () => (await labState(page))?.lab?.rulesVersion)
    .toBe(11);
  await tap(page, 'b');
  await tap(page, 'x');
  await selectPersonnelRow(page, 'page:recruitment');
  await selectPersonnelRow(page, 'page:employee:jun');
  await selectPersonnelRow(page, 'assign:jun:safety');
  expect((await labState(page)).lab.teams).toEqual({
    research: 1,
    safety: 2,
    service: 1,
  });
  expect((await labState(page)).lab.decisions).toBe(5);
  await tap(page, 'x');
  await selectPersonnelRow(page, 'page:recruitment');
  await selectPersonnelRow(page, 'page:employee:ada');
  await selectPersonnelRow(page, 'thoughts:ada');
  const state = await labState(page);
  expect(state.dialogue.actorId).toBe('ada');
  expect(state.dialogue.lines[0].text).toContain(
    'Cooling cannot serve every rack'
  );
  await tap(page, 'a');
  expect((await labState(page)).dialogue).toBeNull();
  expect((await labState(page)).lab.decisions).toBe(5);
  expect((await labState(page)).world.day).toBe(1);
  expect(errors).toEqual([]);
  await page.screenshot({
    path: `.tmp/neon-personnel-${test.info().project.name}.png`,
  });
});

for (const embedded of [false, true]) {
  test(`causal overheating warns and recovers through real controls in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await openForecast(page, embedded);
    await selectPersonnelRow(page, 'page:ledger', embedded);
    await selectPersonnelRow(page, 'shift', embedded);
    const warned = await labState(page);
    expect(warned.lab.incidentChains.heat.stage).toBe('warning');
    expect(warned.lab.incidents).toBe(0);
    expect(warned.world.day).toBe(2);
    await tap(page, 'b', embedded);
    expect((await labState(page)).menu.page).toBe('main');
    await selectPersonnelRow(page, 'page:incidents', embedded);
    await selectPersonnelRow(page, 'preview:incident:heat', embedded);
    const preview = await labState(page);
    expect(preview.lab).toEqual(warned.lab);
    expect(
      preview.dialogue.lines.map((line: any) => line.text).join(' ')
    ).toContain('Cost 20k and 1 attention');
    await tap(page, 'b', embedded);
    await tap(page, 'x', embedded);
    await selectPersonnelRow(page, 'page:incidents', embedded);
    await selectPersonnelRow(page, 'page:responses', embedded);
    await selectPersonnelRow(page, 'incident:heat', embedded);
    const repaired = await labState(page);
    expect(repaired.lab.cash).toBe(warned.lab.cash - 20);
    expect(repaired.lab.decisions).toBe(5);
    expect(repaired.lab.cooling).toBe(8);
    expect(repaired.lab.incidentChains.heat.stage).toBe('intervention');
    await tap(page, 'x', embedded);
    await selectPersonnelRow(page, 'page:ledger', embedded);
    await selectPersonnelRow(page, 'shift', embedded);
    expect((await labState(page)).lab.incidentChains.heat.stage).toBe(
      'recovery'
    );
    expect((await labState(page)).lab.incidents).toBe(0);
    expect(errors).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    await page.screenshot({
      path: `.tmp/neon-incidents-${test.info().project.name}-${embedded ? 'embedded' : 'standalone'}.png`,
    });
  });
}

async function openProgramSetting(page: Page, embedded: boolean) {
  await openForecast(page, embedded);
  await tap(page, 'b', embedded);
  await selectPersonnelRow(page, 'page:research', embedded);
  await selectPersonnelRow(page, 'page:program', embedded);
  await selectPersonnelRow(page, 'page:setting:hosting', embedded);
  return labState(page);
}

for (const embedded of [false, true]) {
  test(`program configuration inspection is free and cancellable in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const original = await openProgramSetting(page, embedded);
    await selectPersonnelRow(page, 'setting:hosting:district', embedded);
    const preview = await labState(page);
    expect(preview.lab).toEqual(original.lab);
    expect(preview.world.day).toBe(original.world.day);
    const text = preview.dialogue.lines.map((line: any) => line.text).join(' ');
    expect(text).toContain('6k each shift');
    expect(text).toContain('Cost 10k and 1 attention');
    expect(text).toContain('Closing cash changes');
    expect(
      await page.evaluate(async () => {
        const root = JSON.parse(localStorage.getItem('permanentData')!)[
          'neon-covenant-saves-v2'
        ];
        const state = JSON.parse(root.slots[root.activeSlot ?? 0]).state;
        const { wrapDialogueText } = await import(
          '/logic/core/browser/game/mosslight-valley/dialogueRows.js'
        );
        return state.dialogue.lines.every(
          (line: any) => wrapDialogueText(line.text).length <= 6
        );
      })
    ).toBe(true);
    await tap(page, 'b', embedded);
    expect((await labState(page)).dialogue).toBeNull();
    expect((await labState(page)).lab).toEqual(original.lab);
    expect(errors).toEqual([]);
  });

  test(`program configuration confirmation settles its disclosed costs in ${embedded ? 'embedded' : 'standalone'} mode`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const original = await openProgramSetting(page, embedded);
    await selectPersonnelRow(page, 'setting:hosting:district', embedded);
    for (
      let index = 0;
      index < 30 && !(await labState(page)).dialogue.choices.length;
      index++
    )
      await tap(page, 'a', embedded);
    const confirmation = await labState(page);
    expect(confirmation.dialogue.choices).toHaveLength(2);
    expect(confirmation.lab).toEqual(original.lab);
    await page.screenshot({
      path: `.tmp/neon-program-confirm-${test.info().project.name}-${embedded ? 'embedded' : 'standalone'}.png`,
    });
    await tap(page, 'a', embedded);
    const paid = await labState(page);
    expect(paid.lab.cash).toBe(original.lab.cash - 10);
    expect(paid.lab.decisions).toBe(5);
    expect(paid.lab.programs.atlas.settings.hosting).toBe('district');
    expect(paid.lab.programs.lumen).toEqual(original.lab.programs.lumen);
    expect(paid.presentation.forecast.hosting).toBe(6);
    expect(paid.world.day).toBe(1);
    await tap(page, 'x', embedded);
    await selectPersonnelRow(page, 'page:ledger', embedded);
    await selectPersonnelRow(page, 'shift', embedded);
    const settled = await labState(page);
    expect(settled.lab.cash).toBe(paid.presentation.forecast.closingCash);
    expect(settled.lab.programs.atlas.milestones).toEqual(['prototype']);
    expect(settled.lab.report.join(' ')).toContain('hosting 6k');
    expect(settled.world.day).toBe(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('legacy mobile and desktop saves migrate losslessly and preserve a resettable backup', async ({
  page,
}) => {
  await page.goto('/neon-covenant/');
  const original = await page.evaluate(async () => {
    const { createNeonState } = await import(
      '/core/browser/game/neon-covenant/simulation.js'
    );
    const state = createNeonState();
    delete state.lab.rulesVersion;
    delete state.lab.programs;
    delete state.lab.employees;
    Object.assign(state.lab, {
      cash: 137,
      debt: 94,
      hired: 6,
      teams: { research: 0, safety: 0, service: 6 },
      promises: ['ada'],
    });
    state.world.day = 8;
    state.dialogue = null;
    const raw = JSON.stringify({
      game: 'neon-covenant',
      version: 2,
      slot: 2,
      state,
    });
    return raw;
  });
  await page.addInitScript(
    raw =>
      localStorage.setItem(
        'permanentData',
        JSON.stringify({
          'neon-covenant-saves-v2': { slots: { 2: raw }, activeSlot: 2 },
        })
      ),
    original
  );
  await page.reload();
  await expect
    .poll(async () => (await labState(page))?.lab?.rulesVersion)
    .toBe(11);
  const state = await labState(page);
  expect(state.lab.cash).toBe(137);
  expect(state.lab.debt).toBe(94);
  expect(state.lab.employees).toHaveLength(6);
  expect(state.world.day).toBe(8);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('permanentData')!)[
          'neon-covenant-saves-v2'
        ].migrationBackups[2]
    )
  ).toBe(original);
  await tap(page, 'x');
  await selectPersonnelRow(page, 'page:saves');
  await selectPersonnelRow(page, 'page:reset');
  await selectPersonnelRow(page, 'reset');
  await expect.poll(async () => (await labState(page))?.lab?.cash).toBe(180);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('permanentData')!)[
          'neon-covenant-saves-v2'
        ].migrationBackups[2]
    )
  ).toBeUndefined();
});

test('phone and desktop have readable first-run intro, modal controls and an explicit shift clock', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/neon-covenant/');
  await expect
    .poll(async () => (await labState(page))?.dialogue?.actorId)
    .toBe('intro');
  expect(await page.locator('[data-action]').count()).toBe(8);
  await page.waitForTimeout(350);
  expect((await labState(page)).dialogue.index).toBe(0);
  await tap(page, 'a');
  expect((await labState(page)).dialogue.index).toBe(1);
  await tap(page, 'x');
  await tap(page, 'down');
  await tap(page, 'a');
  expect((await labState(page)).menu.page).toBe('dashboard');
  expect((await labState(page)).dialogue.index).toBe(1);
  await tap(page, 'x');
  await tap(page, 'b');
  await tap(page, 'a');
  expect((await labState(page)).menu.page).toBe('ledger');
  expect((await labState(page)).world.day).toBe(1);
  await tap(page, 'a');
  expect((await labState(page)).world.day).toBe(2);
  expect((await labState(page)).lab.cash).toBe(170);
  await tap(page, 'x');
  await tap(page, 'y');
  await tap(page, 'down');
  await tap(page, 'a');
  expect((await labState(page)).quickAction).toBe('research');
  await tap(page, 'b');
  expect((await labState(page)).menu.page).toBe('research');
  const canvas = await page.locator('canvas').boundingBox();
  expect(canvas!.width / canvas!.height).toBeCloseTo(160 / 144, 1);
  if (test.info().project.name === 'phone') {
    const pad = await page.locator('.touch-pad').boundingBox();
    expect(pad!.y + pad!.height).toBeLessThanOrEqual(
      page.viewportSize()!.height
    );
  }
  await page.screenshot({ path: `.tmp/neon-${test.info().project.name}.png` });
  expect(errors).toEqual([]);
});

test('embedded keypad and lazy manual use the independent lab campaign', async ({
  page,
}) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const toy = page.locator('#NEON1');
  await toy.scrollIntoViewIfNeeded();
  await expect(
    toy.getByRole('button', { name: 'Submit', exact: true })
  ).toBeEnabled();
  await tap(page, 'b', true);
  await expect.poll(async () => (await labState(page))?.dialogue).toBeNull();
  await tap(page, 'a', true);
  await expect
    .poll(async () => (await labState(page))?.menu?.page)
    .toBe('ledger');
  await tap(page, 'a', true);
  await expect.poll(async () => (await labState(page))?.world.day).toBe(2);
  await toy.locator('[data-manual-toggle]').click();
  await expect(toy.locator('.manual-body')).toContainText('Only **Ledger');
  await page.goto('/neon-covenant/');
  await expect.poll(async () => (await labState(page))?.world.day).toBe(2);
});

for (const embedded of [false, true]) {
  test(`operating clients and paid maintenance work through the ${embedded ? 'embedded' : 'standalone'} keypad`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/neon-covenant/');
    const serialized = await page.evaluate(async () => {
      const { createNeonState, stepNeon } = await import(
        '/core/browser/game/neon-covenant/simulation.js'
      );
      const { labEntries } = await import(
        '/core/browser/game/neon-covenant/controls.js'
      );
      const press = (state: any, button: string) =>
        stepNeon(stepNeon(state, []), [button]);
      const choose = (state: any, command: string) => {
        const index = labEntries(state).findIndex(
          (entry: string[]) => entry[1] === command
        );
        if (index < 0) throw Error(`Missing controller command ${command}`);
        while (state.menu.selected !== index) state = press(state, 'down');
        return press(state, 'a');
      };
      let state = choose(
        press(press(createNeonState(), 'b'), 'x'),
        'page:orientation'
      );
      state = choose(choose(state, 'lesson:decline'), 'lesson:cooling');
      state = press(state, 'x');
      for (let shift = 0; shift < 6; shift++) {
        state = choose(press(state, 'x'), 'page:ledger');
        state = press(choose(state, 'shift'), 'x');
      }
      state = choose(choose(press(state, 'x'), 'page:research'), 'page:tests');
      for (const id of ['reliability', 'rights', 'oversight']) {
        state = choose(state, `page:testcase:${id}`);
        state = choose(choose(state, `test:probe:${id}`), 'page:tests');
      }
      state = choose(choose(press(state, 'b'), 'page:research'), 'deploy');
      for (let shift = 0; shift < 10; shift++) {
        state = choose(press(state, 'x'), 'page:ledger');
        state = press(choose(state, 'shift'), 'x');
      }
      return JSON.stringify({
        game: 'neon-covenant',
        version: 2,
        slot: 0,
        state: stepNeon(state, []),
      });
    });
    await page.addInitScript(serialized => {
      localStorage.setItem(
        'permanentData',
        JSON.stringify({
          'neon-covenant-saves-v2': { activeSlot: 0, slots: [serialized] },
        })
      );
    }, serialized);
    await page.goto(embedded ? '/' : '/neon-covenant/');
    if (embedded) {
      await page.locator('#NEON1').scrollIntoViewIfNeeded();
      await expect(
        page
          .locator('#NEON1')
          .getByRole('button', { name: 'Submit', exact: true })
      ).toBeEnabled();
    }
    await tap(page, 'x', embedded);
    await selectPersonnelRow(page, 'page:operations', embedded);
    await selectPersonnelRow(page, 'page:deployment:atlas', embedded);
    const before = await labState(page);
    expect(before.lab.deployments.atlas).toEqual({
      adoption: 100,
      maintenance: 63,
      backlog: 0,
    });
    await selectPersonnelRow(page, 'operations-story', embedded);
    expect((await labState(page)).lab).toEqual(before.lab);
    await tap(page, 'b', embedded);
    await tap(page, 'x', embedded);
    await selectPersonnelRow(page, 'page:operations', embedded);
    await selectPersonnelRow(page, 'page:deployment:atlas', embedded);
    await selectPersonnelRow(page, 'service:maintain:atlas', embedded);
    const maintained = await labState(page);
    expect(maintained.lab.cash).toBe(before.lab.cash - 6);
    expect(maintained.lab.decisions).toBe(before.lab.decisions - 1);
    expect(maintained.lab.deployments.atlas.maintenance).toBe(100);
    expect(maintained.world.day).toBe(before.world.day);
    await selectPersonnelRow(page, 'service:triage:atlas', embedded);
    expect((await labState(page)).lab).toEqual(maintained.lab);
    const rows = await page.evaluate(async () => {
      const { labMenuRows } = await import(
        '/core/browser/game/neon-covenant/controls.js'
      );
      const storage = JSON.parse(localStorage.getItem('permanentData')!);
      const saves = storage['neon-covenant-saves-v2'];
      return labMenuRows(JSON.parse(saves.slots[saves.activeSlot ?? 0]).state);
    });
    expect(rows).toHaveLength(7);
    expect(rows.every((row: string) => row.length <= 30)).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    await page.screenshot({
      path: `.tmp/neon-operations-${embedded ? 'embedded' : 'standalone'}-${test.info().project.name}.png`,
    });
    expect(errors).toEqual([]);
  });
}

for (const profile of [
  'new-save',
  'mid-campaign migrated',
  'district-hosted',
]) {
  test(`a ${profile} director can deliver Atlas and finish independently through real controller menus`, async ({
    page,
  }) => {
    const migrated = profile === 'mid-campaign migrated';
    const district = profile === 'district-hosted';
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      const tools = new Map();
      (window as any).labTools = tools;
      Object.defineProperty(document, 'modelContext', {
        configurable: true,
        value: {
          registerTool: (tool: any) => tools.set(tool.name, tool),
          unregisterTool: (name: string) => tools.delete(name),
        },
      });
    });
    await page.goto('/neon-covenant/');
    await expect
      .poll(() => page.evaluate(() => (window as any).labTools.has('neon_act')))
      .toBe(true);
    const act = async (actions: string[]) =>
      page.evaluate(
        actions =>
          JSON.parse(
            (window as any).labTools.get('neon_act').execute({ actions })
              .content[0].text
          ).state,
        actions
      );
    const choose = async (command: string) => {
      const selection = await page.evaluate(async command => {
        const tools = (window as any).labTools;
        const state = JSON.parse(
          tools.get('neon_observe').execute().content[0].text
        ).state;
        const { labEntries } = await import(
          '/core/browser/game/neon-covenant/controls.js'
        );
        return {
          current: state.menu.selected,
          target: labEntries(state).findIndex(
            (entry: string[]) => entry[1] === command
          ),
        };
      }, command);
      expect(selection.target).toBeGreaterThanOrEqual(0);
      const steps = Array(Math.abs(selection.target - selection.current)).fill(
        selection.target > selection.current ? 'down' : 'up'
      );
      return act([...steps, 'a']);
    };
    await act(['b']);
    await act(['x']);
    await choose('page:orientation');
    await choose(district ? 'lesson:clinic' : 'lesson:decline');
    await choose(district ? 'lesson:decline' : 'lesson:cooling');
    await act(['x']);
    if (district) {
      await act(['x']);
      await choose('page:research');
      await choose('page:program');
      await choose('page:setting:hosting');
      let proposal = await choose('setting:hosting:district');
      for (
        let pageIndex = 0;
        pageIndex < 30 && !proposal.dialogue.choices.length;
        pageIndex++
      )
        proposal = await act(['a']);
      expect(proposal.dialogue.choices).toHaveLength(2);
      const configured = await act(['a']);
      expect(configured.lab.programs.atlas.settings.hosting).toBe('district');
      expect(configured.lab.cooling).toBe(4);
    }
    for (let shift = 0; shift < 6; shift++) {
      await act(['x']);
      await choose('page:ledger');
      await choose('shift');
      await act(['x']);
    }
    await act(['x']);
    await choose('page:research');
    await choose('page:tests');
    for (const id of ['reliability', 'rights', 'oversight']) {
      await choose(`page:testcase:${id}`);
      await choose(`test:probe:${id}`);
      await choose('page:tests');
    }
    await act(['b']);
    await choose('page:research');
    let state = await choose('deploy');
    expect(state.lab.deployed).toEqual(['atlas']);
    if (migrated) {
      const historical = structuredClone(state);
      historical.lab.rulesVersion = 1;
      delete historical.lab.programs;
      delete historical.lab.deployments;
      delete historical.lab.evaluations;
      delete historical.lab.testingBudget;
      delete historical.lab.incidentChains;
      delete historical.lab.incidentGrace;
      delete historical.lab.lastIncidentCost;
      const serialized = JSON.stringify({
        game: 'neon-covenant',
        version: 2,
        slot: 0,
        state: historical,
      });
      await page.evaluate(
        serialized =>
          (window as any).labTools
            .get('neon_import_save')
            .execute({ save: serialized }),
        serialized
      );
      state = JSON.parse(
        await page.evaluate(
          () =>
            (window as any).labTools.get('neon_observe').execute().content[0]
              .text
        )
      ).state;
      expect(state.lab.rulesVersion).toBe(11);
      expect(state.lab.incidentGrace).toBe(2);
      for (const field of [
        'cash',
        'debt',
        'research',
        'evaluated',
        'deployed',
        'contracts',
        'incidents',
        'employees',
      ]) {
        expect(state.lab[field]).toEqual(historical.lab[field]);
      }
      expect(state.world.day).toBe(historical.world.day);
    }
    for (let shift = 6; shift < 28; shift++) {
      await act(['x']);
      if (state.lab.deployments.atlas.maintenance <= 64) {
        await choose('page:operations');
        await choose('page:deployment:atlas');
        const before = state.lab.cash;
        state = await choose('service:maintain:atlas');
        expect(state.lab.cash).toBe(before - 6);
        expect(state.lab.deployments.atlas.maintenance).toBe(100);
        await act(['b']);
      }
      await choose('page:ledger');
      state = await choose('shift');
      if (!state.lab.outcome) await act(['x']);
    }
    expect(state.lab.outcome).toBe('independent');
    expect(state.lab.cash).toBeGreaterThanOrEqual(state.lab.debt);
    expect(state.dialogue.actorId).toBe('resolution');
    expect(errors).toEqual([]);
    if (!district) expect(state.lab.cash).toBe(migrated ? 164 : 135);
    if (district) {
      expect(state.lab.fulfilled).toEqual(['clinic']);
      expect(state.lab.cash).toBe(175);
      expect(state.lab.incidents).toBe(0);
      expect(state.lab.programs.atlas.milestones).toEqual([
        'prototype',
        'pilot',
        'release',
      ]);
    }
  });
}

for (const action of ['undo', 'clear']) {
  test(`Planning Desk ${action} restores staffing and attention after reload`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/neon-covenant/');
    await expect
      .poll(async () => (await labState(page))?.lab?.rulesVersion)
      .toBe(11);
    await tap(page, 'b');
    const before = await labState(page);
    await tap(page, 'x');
    await selectPersonnelRow(page, 'page:recruitment');
    await selectPersonnelRow(page, 'page:employee:jun');
    await selectPersonnelRow(page, 'assign:jun:safety');
    const assigned = await labState(page);
    expect(assigned.lab.planning.orders).toHaveLength(1);
    expect(assigned.lab.decisions).toBe(before.lab.decisions - 1);
    await page.reload();
    await expect
      .poll(async () => (await labState(page))?.lab?.planning?.orders)
      .toEqual(assigned.lab.planning.orders);
    await selectPersonnelRow(page, 'page:planning');
    await selectPersonnelRow(page, `plan:${action}`);
    const restored = await labState(page);
    expect(restored.lab.planning.orders).toEqual([]);
    expect(restored.lab.teams).toEqual(before.lab.teams);
    expect(restored.lab.employees).toEqual(before.lab.employees);
    expect(restored.lab.decisions).toBe(before.lab.decisions);
    expect(restored.world.day).toBe(before.world.day);
    expect(await labSaveIsValid(page)).toBe(true);
    expect(errors).toEqual([]);
  });
}
