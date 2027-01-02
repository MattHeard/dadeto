import { expect, test } from '@jest/globals';
import {
  createNeonState,
  menuCommand,
} from '../../../../src/core/browser/game/neon-covenant/simulation.js';
import { manageLab } from '../../../../src/core/browser/game/neon-covenant/management.js';

test.each(['plan:undo', 'plan:clear'])(
  'preserves permanent spending through %s on a mixed draft',
  command => {
    let state = createNeonState();
    state.dialogue = null;
    for (const action of [
      'assign:ada:service',
      'configure:size:compact',
      'configure:size:frontier',
      'infra:backupPower',
    ])
      state = menuCommand(state, action);
    expect(state.lab.planning.orders).toHaveLength(4);
    state = manageLab(state, 'rest');
    const rows = [];
    for (let i = 0; i < 5; i++) {
      state = menuCommand(state, command);
      const {
        cash,
        decisions,
        teams,
        programs,
        infrastructure,
        planning,
        morale,
      } = state.lab;
      rows.push({
        cash,
        decisions,
        teams,
        size: programs.atlas.settings.size,
        infrastructure,
        planning,
        morale,
        toast: state.toast,
      });
    }
    expect(rows).toMatchSnapshot();
  }
);
