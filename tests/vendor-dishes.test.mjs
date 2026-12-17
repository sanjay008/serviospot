import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  dishLabel, dishNameError, dishSetup, enabledItems, hasFood,
  readDishGroups, resumePage, wizardPages,
} from '../src/flow2/data/vendorDishes.ts';

const contract = readFileSync(new URL('../docs/vendor-dishes-backend.md', import.meta.url), 'utf8');
const [options, request, reply, validation] = [...contract.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) => JSON.parse(match[1]));

test('only official or custom cuisines insert the menu before delivery', () => {
  assert.equal(hasFood(['dutch'], []), true);
  assert.equal(hasFood([], ['Indonesian']), true);
  assert.equal(hasFood([], ['  ']), false);
  assert.deepEqual(wizardPages(hasFood([], [])), [0, 1, 2, 3, 4]);
  assert.deepEqual(wizardPages(true), [0, 1, 'dishes', 2, 3, 4]);
});

test('resume keeps the backend step numbers and skips the menu without food', () => {
  assert.equal(resumePage([], true, false), 0);
  assert.equal(resumePage([1], true, false), 1);
  assert.equal(resumePage([1, 2], true, false), 'dishes');
  assert.equal(resumePage([1, 2], false, false), 2);
  assert.equal(resumePage(reply.data.completed_steps, true, reply.data.dishes_completed), 2);
  assert.equal(resumePage([1, 2, 3], true, 1), 3);
  assert.equal(resumePage([1, 2, 3, 4], true, true), 4);
});

test('setup labels, descriptions and per-type choices come from the contract', () => {
  const [setup] = dishSetup(options.data.dish_types);
  assert.equal(setup.code, request.dish_groups[0].type_code);
  assert.equal(dishLabel(setup.label, 'nl'), 'Vegetarisch gerecht');
  assert.equal(dishLabel(setup.description, 'en'), 'Dishes without meat or fish');
  assert.deepEqual(setup.options.map((option) => option.code), ['halal', 'vegan', 'vegetarian']);
  assert.equal(request.step, 2);
  assert.equal(request.section, 'dishes_drinks');
});

test('admin order, disabled options and new types work without app changes', () => {
  const types = dishSetup([
    { code: 'a', sort_order: 2 }, { code: 'b', is_active: '0' },
    { code: 'c', sort_order: 1, options: [{ code: 'sugar_free' }, { code: 'off', is_active: false }] },
  ]);
  assert.deepEqual(types.map((item) => item.code), ['c', 'a']);
  assert.deepEqual(types[0].options.map((item) => item.code), ['sugar_free']);
});

test('saved disabled items survive editing and only enabled items count', () => {
  const groups = readDishGroups(reply.data.dish_groups);
  assert.deepEqual(groups, request.dish_groups);
  assert.deepEqual(enabledItems(groups[0]).map((item) => item.name), ['Aloe', 'Baigan']);
  assert.equal(enabledItems(groups[0]).length, reply.data.dish_groups[0].enabled_count);
  assert.deepEqual(readDishGroups([]), []);
});

test('invalid names include blank and case-insensitive duplicates even when disabled', () => {
  const items = [{ name: 'Daal', enabled: false }, { name: ' daAL ', enabled: true }, { name: ' ', enabled: true }];
  assert.equal(dishNameError(items, 0), '');
  assert.ok(dishNameError(items, 1));
  assert.ok(dishNameError(items, 2));
  assert.ok(validation.errors['dish_groups.0.items.1.name']);
});
