import { expect, test } from '@jest/globals';
import {
  actForShift,
  advanceCampaignAct,
  availableChapterScenes,
  chapterSceneLabel,
  createCampaignAct,
  migrateCampaignAct,
} from '../../../../src/core/browser/game/neon-covenant/campaign.js';

test('preserves calendar boundaries, shift transitions and the closing day', () => {
  const rows = [];
  for (let day = 0; day <= 30; day++) {
    const act = actForShift(day);
    const campaignAct = createCampaignAct(day - 1);
    const transition = advanceCampaignAct({ campaignAct }, day);
    expect(transition.act).toEqual(act);
    expect(transition.campaignAct).toEqual(createCampaignAct(day));
    rows.push([day, act.id, transition.campaignAct, transition.changed]);
  }
  expect(rows).toMatchSnapshot();
  expect(advanceCampaignAct({}, 1).changed).toBe(true);
  expect(actForShift(NaN)).toEqual(actForShift(1));
});

test('preserves earned scene order and labels', () => {
  const lab = {
    programs: { one: { milestones: [] }, two: { milestones: [] } },
    deployed: [],
    fulfilled: [],
  };
  expect(availableChapterScenes(lab, 14)).toEqual([]);
  lab.programs.two.milestones.push('prototype');
  lab.deployed.push('atlas');
  lab.fulfilled.push('clinic');
  expect(availableChapterScenes(lab, 13)).toEqual(['prototype', 'users']);
  const scenes = availableChapterScenes(lab, 14);
  expect(scenes).toEqual(['prototype', 'users', 'sharedRecord']);
  expect([...scenes, 'missing'].map(chapterSceneLabel)).toMatchSnapshot();
});

test.each([1, 29])(
  'upgrades rules eight on day %i without changing the source',
  day => {
    const state = {
      slot: 2,
      world: { day },
      lab: { rulesVersion: 8, cash: 31 },
    };
    expect(migrateCampaignAct(state)).toMatchSnapshot();
    expect(state.lab).toEqual({ rulesVersion: 8, cash: 31 });
  }
);
