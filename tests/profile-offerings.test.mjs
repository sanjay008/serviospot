import assert from 'node:assert/strict';
import test from 'node:test';
import { activeOfferings, initialSections, toggleRegion, toggle } from '../src/flow2/data/profileOfferings.ts';
import { profileErrors } from '../src/flow2/data/profileErrors.ts';
import { validateCustomCuisine } from '../src/flow2/data/customCuisines.ts';

const draft = {
  cuisine_regions: ['east', 'west'], cuisines: ['a', 'b', 'shared'], custom_cuisines: ['Example'],
  drink_offerings: ['tea'], service_offerings: ['staff'], rental_items: ['tent'],
};
const regions = [
  { value: 'east', cuisines: [{ value: 'a' }, { value: 'shared' }] },
  { value: 'west', cuisines: [{ value: 'b' }, { value: 'shared' }] },
];

test('all category combinations restore only their selected services', () => {
  const codes = ['foods_drinks', 'drinks', 'service', 'rentals'];
  for (let mask = 0; mask < 16; mask++) {
    const selected = codes.filter((_, index) => mask & (1 << index));
    const result = activeOfferings(draft, selected);
    assert.deepEqual(initialSections(result), selected);
    assert.deepEqual(result.custom_cuisines, mask & 1 ? draft.custom_cuisines : []);
    assert.deepEqual(result.cuisine_regions, mask & 1 ? draft.cuisine_regions : []);
  }
});

test('turning a category off and back on preserves unsaved choices', () => {
  const selected = toggle(initialSections(draft), 'service');
  assert.deepEqual(activeOfferings(draft, selected).service_offerings, []);
  assert.deepEqual(activeOfferings(draft, toggle(selected, 'service')).service_offerings, ['staff']);
});

test('removing one region keeps shared cuisines and custom additions', () => {
  const next = toggleRegion(draft, 'east', regions);
  assert.deepEqual(next.cuisines, ['b', 'shared']);
  assert.deepEqual(next.custom_cuisines, ['Example']);
  assert.deepEqual(next.cuisine_regions, ['west']);
});

test('a custom cuisine alone restores the food step', () => {
  const empty = activeOfferings(draft, []);
  assert.deepEqual(initialSections({ ...empty, custom_cuisines: ['Example'] }), ['foods_drinks']);
  assert.ok(validateCustomCuisine(' EXAMPLE ', ['Example'], []));
});

test('indexed API errors point to the right region and category', () => {
  assert.deepEqual(profileErrors({ 'cuisines[1]': 'Check cuisine', 'drink_offerings.0': 'Check drink' }, draft.cuisines, regions),
    { 'cuisines.west': 'Check cuisine', drink_offerings: 'Check drink' });
});
