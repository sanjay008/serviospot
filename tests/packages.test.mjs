import test from 'node:test';
import assert from 'node:assert/strict';
import { packageChoices, packageDraft, changedPackageFields, packageMoney } from '../src/flow2/data/packages.ts';

const item = {
  id: 101, title: 'Lunch', category: 'food', number_of_guests: 10, price_cents: 1500,
  description: 'Lunch buffet', dishes: ['Nasi', 'Bami'], capabilities: ['buffet'], diet: ['halal', 'vegetarian'],
};
test('categories use code and language-specific labels, switches use option values', () => {
  const rows = [{ code: 'food', value: 'buffet', label_nl: 'Eten', label_en: 'Food', label_ar: 'طعام' }];
  assert.deepEqual(packageChoices(rows, 'nl', true), [{ code: 'food', label: 'Eten' }]);
  assert.equal(packageChoices(rows, 'ar', true)[0].label, 'طعام');
  assert.equal(packageChoices(rows, 'en')[0].code, 'buffet');
  assert.equal(packageChoices([{ code: 'gluten_free', label: 'Gluten free' }], 'en')[0].code, 'gluten_free');
});
test('guest count, dishes, description and switches stay independent', () => {
  const original = packageDraft(item);
  assert.equal(original.number_of_guests, 10);
  assert.equal(original.description, 'Lunch buffet');
  assert.deepEqual(changedPackageFields(original, { ...original, number_of_guests: 12 }), { number_of_guests: 12 });
  assert.deepEqual(changedPackageFields(original, { ...original, diet: [], capabilities: [] }), { diet: [], capabilities: [] });
  assert.deepEqual(changedPackageFields(original, { ...original, diet: ['vegetarian', 'halal'] }), {});
  assert.deepEqual(changedPackageFields(original, { ...original, dishes: ['Bami', 'Nasi'] }), { dishes: ['Bami', 'Nasi'] });
  assert.deepEqual(changedPackageFields(original, { ...original, diet: ['vegan', 'gluten_free'] }), { diet: ['vegan', 'gluten_free'] });
});
test('legacy null guests do not become defaults on edit', () => {
  const legacy = packageDraft({ id: 3, number_of_guests: null, dishes: [] });
  assert.equal(legacy.number_of_guests, null);
  assert.deepEqual(changedPackageFields(legacy, { ...legacy, title: 'New' }), { title: 'New' });
  const old = packageDraft({ id: 4, number_of_guests: null, dishes: [], description: 'Serves 8 people. Includes: Nasi, Bami' });
  assert.equal(old.number_of_guests, 8);
  assert.deepEqual(old.dishes, ['Nasi', 'Bami']);
  assert.equal(packageDraft().number_of_guests, 50);
});
test('prices are displayed in the supplied currency', () => {
  assert.match(packageMoney(1500, 'EUR', 'nl'), /15,00/);
  assert.match(packageMoney(1299, 'GBP', 'en'), /£12.99/);
});

test('old category cache and fresh responses produce the same dropdown in every language', () => {
  const categories = [{ code: 'food', label_en: 'Food', label_nl: 'Eten', label_ar: 'طعام' }];
  for (const [lang, label] of Object.entries({ en: 'Food', nl: 'Eten', ar: 'طعام' })) {
    for (const data of [categories, { categories }]) {
      assert.deepEqual(packageChoices(data, lang, true), [{ code: 'food', label }]);
    }
  }
  assert.deepEqual(packageChoices({ categories: [] }, 'nl', true), []);
  assert.deepEqual(packageChoices({ categories: null }, 'nl', true), []);
  assert.deepEqual(packageChoices({ categories }, 'nl'), []);
});
