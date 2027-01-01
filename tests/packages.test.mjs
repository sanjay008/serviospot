import { packageText } from '../src/localization/packageText.ts';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { packageCategories, packageGroup, isPriceInput, packageChoices, packageDraft, changedPackageFields, packageMoney } from '../src/flow2/data/packages.ts';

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

test('package pricing defaults and edits preserve the selected unit', () => {
  const original = packageDraft(item);
  assert.equal(original.price_type, 'per_person');
  for (const price_type of ['fixed', 'per_hour']) {
    const edited = packageDraft({ ...item, price_type });
    assert.deepEqual(changedPackageFields(original, edited), { price_type });
    assert.deepEqual(changedPackageFields(edited, edited), {});
  }
  assert.equal(packageDraft({ ...item, price_unit: 'hour' }).price_type, 'per_hour');
});
test('prices allow decimal commas and points but reject invalid pasted input', () => {
  for (const price of ['', '12', '12.', '12.50', '12,50']) assert.ok(isPriceInput(price));
  for (const price of ['abc', '1e2', '-12', '1.2.3', '12,345', '€10']) assert.ok(!isPriceInput(price));
});

test('onboarding groups produce only four package categories and localized contents titles', () => {
  const sections = ['rentals', 'service', 'drinks', 'foods_drinks', 'dessert', 'other'].map(value => ({ value }));
  const catalog = JSON.parse(readFileSync(new URL('../docs/package-translations.en-nl-ar.json', import.meta.url)));
  const translate = lang => key => packageText(catalog, lang, key);
  const en = packageCategories(sections, translate('en'));
  assert.deepEqual(en.map(row => row.label), ['Food', 'Drinks', 'Services', 'Rental']);
  assert.deepEqual(en.map(row => row.title), ['Dishes', 'Drinks', 'Services', 'Products']);
  assert.deepEqual(packageCategories(sections, translate('nl')).map(row => row.title), ['Gerechten', 'Dranken', 'Diensten', 'Producten']);
  assert.deepEqual(packageCategories([{value:'drinks'}], translate('en')), [en[1]]);
  for (const row of en) assert.equal(packageGroup(row.code).section, row.section);
  assert.equal(packageGroup('equipment').section, 'rentals');
  assert.equal(packageGroup('staff').section, 'service');
  assert.equal(packageGroup('coffee').section, 'drinks');
});

test('package labels use server copy and preserve replacement values', () => {
  assert.equal(packageText({ Drinks: { nl: 'Nieuw label' } }, 'nl', 'Drinks'), 'Nieuw label');
  assert.equal(packageText({ 'Serves {count}': 'Voor {count}' }, 'nl', 'Serves {count}', { count: 8 }), 'Voor 8');
  assert.equal(packageText(undefined, 'nl', 'Products'), 'Products');
});

test('every package translation includes all languages and placeholders', () => {
  const catalog = JSON.parse(readFileSync(new URL('../docs/package-translations.en-nl-ar.json', import.meta.url)));
  for (const [key, entry] of Object.entries(catalog)) {
    for (const lang of ['en', 'nl', 'ar']) {
      assert.ok(entry[lang]?.trim(), key);
      assert.deepEqual(entry[lang].match(/\{\w+\}/g), key.match(/\{\w+\}/g), key);
    }
  }
});
