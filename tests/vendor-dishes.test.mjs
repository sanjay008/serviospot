import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  confirmedMenu, verifyMenuSave, menuRecord, menuRequest, menuSnapshot, saveMenu, offeringRequest, dishLabel, dishNameError, draftNameError, dishSetup, enabledItems, hasFood,
  foodCategories, profileDishGroups, profileMenuOfferings, isDrinkDishType, readDishGroups, resumePage, toggleSection, wizardPages,
} from '../src/flow2/data/vendorDishes.ts';

const contract = readFileSync(new URL('../docs/vendor-dishes-backend.md', import.meta.url), 'utf8');
const [options, request, reply, validation] = [...contract.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) => JSON.parse(match[1]));

test('saved menus require an official or custom cuisine', () => {
  assert.equal(hasFood(['dutch'], []), true);
  assert.equal(hasFood([], ['Indonesian']), true);
  assert.equal(hasFood([], ['  ']), false);
  assert.deepEqual(wizardPages(false), [0, 1, 2, 3, 4]);
  assert.deepEqual(wizardPages(true), [0, 1, 'dishes', 2, 3, 4]);
  assert.equal(isDrinkDishType('drink'), true);
  assert.equal(isDrinkDishType('drinks'), true);
  assert.equal(isDrinkDishType('vegetarian'), false);
});

test('resume keeps the backend step numbers and skips the menu without food', () => {
  assert.equal(resumePage([], true, false), 0);
  assert.equal(resumePage([1], true, false), 1);
  assert.equal(resumePage([1, 2], true, false), 'dishes');
  assert.equal(resumePage([1, 2], false, false), 2);
  assert.equal(resumePage([1, 2], true, false, false), 'dishes');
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

test('new items stay out of the enabled count and block Next until confirmed', () => {
  const items = [{ name: 'Tea', enabled: true }, { name: '', draftName: 'Coffee', enabled: true }];
  assert.equal(enabledItems({ items }).length, 1);
  assert.ok(dishNameError(items, 1));
  assert.equal(draftNameError(items, 1), '');
  items[1] = { name: 'Coffee', enabled: true };
  assert.equal(dishNameError(items, 1), '');
  assert.equal(enabledItems({ items }).length, 2);
});

test('editing checks all other names and keeps the original available for cancel', () => {
  const items = [{ name: 'Tea', draftName: ' coffee ', enabled: true }, { name: 'Coffee', enabled: false }];
  assert.ok(draftNameError(items, 0));
  items[0].draftName = ' ';
  assert.ok(draftNameError(items, 0));
  items[0].draftName = 'tea';
  assert.equal(draftNameError(items, 0), '');
  assert.equal(items[0].name, 'Tea');
});

test('Foods & Drinks toggles Menu immediately without losing other sections', () => {
  const selected = ['drinks', 'service', 'rentals'];
  const pages = (sections) => wizardPages(sections.length > 0);
  assert.deepEqual(pages(selected), [0, 1, 'dishes', 2, 3, 4]);
  const food = toggleSection(selected, 'foods_drinks');
  assert.equal(pages(food)[2], 'dishes');
  const removed = toggleSection(food, 'foods_drinks');
  assert.deepEqual(removed, selected);
  assert.equal(pages(removed)[2], 'dishes');
  assert.deepEqual(pages([]), [0, 1, 2, 3, 4]);
});

test('menu includes the same offerings as step 2 without personal fields', () => {
  const draft = {
    cuisines: ['surinamese_hindustani'], customCuisines: [], drinkOfferings: [],
    serviceOfferings: [], rentalItems: [], email: 'private@example.com',
  };
  const offerings = offeringRequest(draft, ['suriname_caribbean']);
  const groups = [{ type_code: 'snack', items: [{ name: 'Popcorn', enabled: true }], option_codes: ['vegan'] }];
  const menu = JSON.parse(JSON.stringify(menuRequest(groups, 'en', offerings)));
  assert.deepEqual(menu, {
    step: 2, section: 'dishes_drinks', lang: 'en', dish_groups: groups,
    cuisine_regions: ['suriname_caribbean'], cuisines: ['surinamese_hindustani'],
    custom_cuisines: [], drink_offerings: [], service_offerings: [], rental_items: [],
  });
  assert.equal(confirmedMenu({ step_completed: 2, dishes_completed: false, dish_groups: [] }), null);
  assert.deepEqual(confirmedMenu({ step_completed: 2, dishes_completed: true, dish_groups: groups }), groups);
});

test('custom cuisine and mixed offerings survive a menu clear', () => {
  const offerings = offeringRequest({
    cuisines: [], customCuisines: ['Custom'], drinkOfferings: ['coffee'],
    serviceOfferings: ['staff'], rentalItems: ['tables'],
  }, []);
  const menu = menuRequest([], 'nl', offerings);
  assert.deepEqual(menu, { ...offerings, section: 'dishes_drinks', lang: 'nl', dish_groups: [] });
  assert.deepEqual(menu.custom_cuisines, ['Custom']);
  assert.deepEqual(menu.service_offerings, ['staff']);
});

const menuOffers = offeringRequest({
  cuisines: ['surinamese_hindustani'], customCuisines: [], drinkOfferings: [],
  serviceOfferings: [], rentalItems: [],
}, ['suriname_caribbean']);

test('Dutch snack submission includes the selected offerings in the same request', async () => {
  const sent = [];
  const groups = [{ type_code: 'snack', items: [{ name: 'Tes4', enabled: true }], option_codes: [] }];
  await saveMenu(groups, 'nl', menuOffers, async (payload) => sent.push(payload));
  assert.deepEqual(sent, [{ ...menuOffers, step: 2, section: 'dishes_drinks', lang: 'nl', dish_groups: groups }]);
});

test('a valid menu save never sends a second request', async () => {
  let calls = 0;
  await saveMenu([], 'nl', menuOffers, async () => { calls++; return reply.data; });
  assert.equal(calls, 1);
});

test('never retry network, authentication, dish validation or server failures', async () => {
  for (const status of [0, 401, 403, 422, 500]) {
    let calls = 0;
    const failure = { status, errors: status === 422 ? { 'dish_groups.0.items.0.name': 'Invalid' } : { offerings: 'Missing' } };
    await assert.rejects(saveMenu([], 'ar', menuOffers, async () => { calls++; throw failure; }), (e) => e === failure);
    assert.equal(calls, 1);
  }
});

test('offering validation is returned without repeating the rejected write', async () => {
  let calls = 0;
  const failure = { status: 422, errors: { offerings: 'Choose at least one offering' } };
  await assert.rejects(saveMenu([], 'en', menuOffers, async () => {
    calls++;
    throw failure;
  }), (e) => e === failure);
  assert.equal(calls, 1);
});

test('ordinary step 2 acknowledgement does not confirm a menu save', async () => {
  const groups = request.dish_groups;
  const ordinary = { step_completed: 2, dishes_completed: false, dish_groups: [] };
  const saved = await saveMenu(groups, 'en', menuOffers, async () => ordinary);
  const result = await verifyMenuSave(saved, groups, async () => ordinary);
  assert.equal(result.groups, null);
  assert.equal(result.status, 'not-saved/not-saved');
});

test('incomplete menu acknowledgement recovers only from matching saved state', async () => {
  const groups = request.dish_groups;
  const stored = { dishes_completed: 1, dish_groups: groups };
  const confirmed = await verifyMenuSave({ step_completed: 2 }, groups, async () => stored);
  assert.deepEqual(confirmed.groups, groups);
  for (const changed of [
    { ...groups[0], items: [] },
    { ...groups[0], option_codes: [] },
    { ...groups[0], items: groups[0].items.map(i => ({ ...i, enabled: !i.enabled })) },
  ]) {
    const stale = { ...stored, step_completed: 2, dish_groups: [changed] };
    assert.equal((await verifyMenuSave(stale, groups, async () => stale)).groups, null);
  }
});

test('matching save including explicit menu clear does not need a read', async () => {
  for (const groups of [[], request.dish_groups]) {
    const saved = { step_completed: '2', dishes_completed: '1', dish_groups: groups };
    const result = await verifyMenuSave(saved, groups, async () => assert.fail('unexpected read'));
    assert.deepEqual(result.groups, groups);
  }
});

test('production PHP maps and string flags still confirm the saved menu', async () => {
  const groups = request.dish_groups;
  const phpGroups = Object.fromEntries(groups.map((group, index) => [String(index), {
    ...group,
    items: Object.fromEntries(group.items.map((item, itemIndex) => [String(itemIndex), {
      name: item.name,
      enabled: item.enabled ? '1' : '0',
    }])),
    option_codes: Object.fromEntries(group.option_codes.map((code, optionIndex) => [String(optionIndex), code])),
    enabled_count: 2,
  }]));
  const saved = menuRecord({
    message: 'Gerechten opgeslagen.',
    onboarding: { step_completed: 2, dishes_completed: false, dish_groups: [] },
    step_completed: 2,
    dishes_completed: 'true',
    dish_groups: phpGroups,
  });
  const result = await verifyMenuSave(saved, groups, async () => assert.fail('unexpected read'));
  assert.deepEqual(result.groups, groups);
  assert.deepEqual(menuSnapshot(groups), groups);
});

test('food categories keep vendor labels, order and options without adding request categories', () => {
  const types = dishSetup([
    { code: 'snack' }, { code: 'drink' },
    { code: 'chicken', label_en: 'Meat', options: [{ code: 'halal' }] },
  ]);
  const rows = foodCategories(types);
  assert.deepEqual(rows.map(row => row.code), ['snack', 'chicken']);
  assert.equal(rows[1].label.en, 'Meat');
  assert.equal(rows[1].options[0].code, 'halal');
  assert.deepEqual(foodCategories([]), []);
});

test('profile dishes retain disabled items and dietary options but exclude drink groups', () => {
  const snack = { type_code: 'snack', option_codes: ['halal'], items: [{ name: 'Samosa', enabled: false }] };
  const saved = { onboarding: { dish_groups: { 1: snack, 2: { ...snack, type_code: 'drink' } } } };
  assert.deepEqual(profileDishGroups(saved), [snack]);
  assert.deepEqual(profileDishGroups({ dish_groups: [] }), []);
});

test('editing a profile menu keeps existing offerings and omits unrelated profile fields', () => {
  const choices = {
    cuisine_regions: ['asia'], cuisines: ['thai'], custom_cuisines: ['Family recipes'],
    drink_offerings: ['tea'], service_offerings: ['staff'], rental_items: ['chairs'],
  };
  const saved = { vendor_onboarding: { ...choices, city: 'Amsterdam', dish_groups: [] } };
  assert.deepEqual(profileMenuOfferings(saved), { step: 2, ...choices });
});
