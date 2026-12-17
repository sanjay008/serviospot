# ServioSpot Dishes & Drinks — staging response guide

Use this guide to verify the mobile onboarding round trip after the backend deploy. It follows the vendor journey from loading app options through saving a menu and resuming onboarding.

## Flow at a glance

1. Load app options. The response supplies active dish types and their dietary options; vendor menu data is not included.
2. Save ordinary onboarding step 2 (cuisines and offerings).
3. If the vendor selected food, show the Dishes & Drinks subsection and save its menu snapshot.
4. If the vendor did not select food, mark the subsection complete and skip it.
5. Reload onboarding state to confirm the correct resume screen and saved menu.

**Terminology:** `step_completed` and `next_step` refer to the numbered onboarding steps. Dishes & Drinks is a subsection of step 2, not a separate numbered API step. Therefore `next_step: 3` may be returned while the UI still needs to show Dishes & Drinks; use `dishes_completed` together with the selected food cuisines to decide whether to show that subsection.

## Prerequisites

- Authenticate with `token` and `company_login` as usual.
- The feature flag is `config/serviospot.php` → `dishes_drinks_enabled`.
- Examples below show Dutch (`lang: "nl"`) and are excerpts where indicated.

## 1. Load app options

`POST /api/serviospot/getAppOptions`

Request:

```json
{ "token": "<verify_token>", "company_login": "catering", "lang": "nl" }
```

Success (excerpt):

```json
{
  "status_code": 200,
  "status": true,
  "message": "App options.",
  "data": {
    "lang": "nl",
    "version": "1710000000",
    "options": { "dish_counts": [], "drink_offerings": [] },
    "cuisine_hierarchy": [],
    "dish_types": [
      {
        "code": "vegetarian",
        "label_nl": "Vegetarisch gerecht",
        "label_en": "Vegetarian dish",
        "label_ar": "طبق نباتي",
        "description_nl": "Gerechten zonder vlees of vis",
        "description_en": "Dishes without meat or fish",
        "description_ar": "أطباق بدون لحوم أو أسماك",
        "sort_order": 50,
        "is_active": true,
        "options": [
          { "code": "halal", "label_nl": "Halal", "label_en": "Halal", "label_ar": "حلال", "sort_order": 1, "is_active": true },
          { "code": "vegan", "label_nl": "Veganistisch", "label_en": "Vegan", "label_ar": "نباتي صرف", "sort_order": 2, "is_active": true },
          { "code": "vegetarian", "label_nl": "Vegetarisch", "label_en": "Vegetarian", "label_ar": "نباتي", "sort_order": 3, "is_active": true }
        ]
      }
    ]
  }
}
```

When the feature is disabled, `dish_types` is `[]`. Vendor menus are never returned here. Existing `dish_counts` and `drink_offerings` remain under `data.options`.

## 2. Save ordinary onboarding step 2

For a food vendor, step 2 saves cuisine selections but does not require menu details yet.

Request:

```json
{
  "token": "<token>",
  "company_login": "catering",
  "step": 2,
  "cuisine_regions": ["netherlands_europe"],
  "cuisines": ["dutch"]
}
```

Success (excerpt):

```json
{
  "status": true,
  "message": "Step 2 completed.",
  "data": {
    "step_completed": 2,
    "completed_steps": [1, 2],
    "next_step": 3,
    "cuisine_regions": ["netherlands_europe"],
    "cuisines": ["dutch"],
    "custom_cuisines": [],
    "dishes_completed": false,
    "dish_groups": []
  }
}
```

Because food is selected and `dishes_completed` is false, the app resumes on the Dishes & Drinks subsection before moving on to the next numbered step. The same applies when the vendor selects a custom cuisine, for example `"custom_cuisines": ["Surinaams huis"]`, with empty or matching regions and cuisines. Until the subsection is saved, expect `dishes_completed: false` and `dish_groups: []`.

## 3. Skip Dishes & Drinks when no food is selected

Drinks-only example:

```json
{ "step": 2, "drink_offerings": ["water_soft_drinks"] }
```

Expect `dishes_completed: true` and `dish_groups: []`; the UI skips the subsection. The same applies to rentals-only, services-only, or an empty cuisine region with no cuisine or custom cuisine selected.

## 4. Save the Dishes & Drinks subsection

Send a complete menu snapshot using `saveVendorOnboarding` with `section: "dishes_drinks"`.

Request:

```json
{
  "token": "<token>",
  "company_login": "catering",
  "step": 2,
  "section": "dishes_drinks",
  "lang": "nl",
  "dish_groups": [
    {
      "type_code": "vegetarian",
      "items": [
        { "name": "Daal", "enabled": false },
        { "name": "Aloe", "enabled": true },
        { "name": "Baigan", "enabled": true }
      ],
      "option_codes": ["halal", "vegetarian"]
    }
  ]
}
```

Success:

```json
{
  "status_code": 200,
  "status": true,
  "message": "Gerechten opgeslagen.",
  "data": {
    "step_completed": 2,
    "completed_steps": [1, 2],
    "next_step": 3,
    "cuisine_regions": ["netherlands_europe"],
    "cuisines": ["dutch"],
    "custom_cuisines": [],
    "dishes_completed": true,
    "dish_groups": [
      {
        "type_code": "vegetarian",
        "items": [
          { "name": "Daal", "enabled": false },
          { "name": "Aloe", "enabled": true },
          { "name": "Baigan", "enabled": true }
        ],
        "option_codes": ["halal", "vegetarian"],
        "enabled_count": 2
      }
    ]
  }
}
```

After this save, the subsection is complete. Resume at Delivery (the next numbered onboarding step) or at the first later incomplete step. `enabled_count` is calculated by the server.

## 5. Handle validation errors

For a duplicate item name and an option that is not valid for the selected dish type, expect HTTP 422 and field-level errors. The request is atomic: nothing is partially persisted.

```json
{
  "status_code": 422,
  "status": false,
  "message": "Controleer de gerechten.",
  "errors": {
    "dish_groups.0.items.1.name": ["Deze naam staat al in de lijst."],
    "dish_groups.0.option_codes.0": ["Deze optie is niet beschikbaar voor dit gerecht."]
  },
  "data": {
    "step": 2,
    "step_completed": null,
    "next_step": 2,
    "errors": {
      "dish_groups.0.items.1.name": ["Deze naam staat al in de lijst."],
      "dish_groups.0.option_codes.0": ["Deze optie is niet beschikbaar voor dit gerecht."]
    }
  }
}
```

## 6. Reload onboarding and verify resume state

Call `getVendorOnboarding` after saving or when the app starts again.

| Vendor state | Expected response | UI behavior |
|---|---|---|
| Food selected, menu not saved | `dishes_completed: false`, `dish_groups: []`; `next_step` may be `3` | Resume on Dishes & Drinks within step 2 |
| Menu saved | `dishes_completed: true`, normalized `dish_groups`; `next_step: 3` or the first later incomplete step | Resume at Delivery or the next incomplete step |
| Food not selected | `dishes_completed: true`, `dish_groups: []` | Skip Dishes & Drinks |

Saved groups include disabled item names so they remain editable after reload. The server calculates `enabled_count`.

## 7. Clear and deletion behavior

`section: "dishes_drinks"` saves a snapshot. Omitted groups and items are deleted as part of that snapshot.

| Action | Result |
|---|---|
| Snapshot omits a group | Group deleted |
| Snapshot omits an item | Item deleted |
| Send `"dish_groups": []` | Menu cleared; `dishes_completed: true` because the subsection was submitted |
| Ordinary step 2 removes all food | Menu cleared; `dishes_completed: false` |
| Ordinary step 2 without `section` while food remains | Existing menu and completion state preserved |
| Legacy Complete Profile step 2 | Same behavior as ordinary step 2 |
| Save for either of two vendor accounts | Menus remain isolated by authenticated vendor; payload vendor IDs are ignored |

## 8. Admin configuration

`/serviospot/dish-types` lets admins add and reorder dish types and configure dietary options for each type. Changes bump the `getAppOptions` `version`.
