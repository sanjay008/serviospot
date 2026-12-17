# Backend request for ServioSpot vendor onboarding

Please implement the following contract for the mobile app. The client needs a conditional **Dishes & Drinks** page between Cuisine and Delivery, with admin-managed dish types and dietary options, and a separate editable menu for each vendor.

## 1. Keep existing onboarding clients working

Keep API steps 1–5 unchanged. The new page is a subsection of step 2, identified by `section: "dishes_drinks"`. Delivery remains API step 3, Profile step 4, Review step 5. The UI shows six pages when a vendor has at least one official cuisine or custom cuisine. Drinks, services, rentals or an empty cuisine region alone do not trigger this page.

Keep normal step 2 saves working, including edits from Complete Profile. Persist cuisines before the new page is opened. When step 2 is complete, include 2 in `completed_steps`. Do not require menu data on a normal cuisine save. Do not make existing vendors repeat completed onboarding. This feature is optional unless a mandatory minimum is agreed separately.

## 2. Admin setup and getAppOptions

Add an admin setup for dish and drink types. Each type needs an immutable unique code, multilingual title and short description, active flag and sort order. Admins must be able to add and reorder types and configure allowed dietary options independently per type. Include translated labels, active flags and sort order for each option. Use stable codes, not translated names, as identifiers.

Seed Snack, Main dish, Chicken dish, Fish dish, Vegetarian dish and Drink. Add Halal, Vegan and Vegetarian as available settings only where applicable. Allow more types and options without releasing another app version. An available setting is not a vendor claim. Keep toggles off until the vendor explicitly enables them.

Return the setup at **data.dish_types** in the existing getAppOptions response, alongside cuisine_hierarchy and options. Example of one type:

```json
{
  "status": true,
  "data": {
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

Do not publish vendor menus in getAppOptions. Preserve the existing `dish_counts` and `drink_offerings` fields. Publish the new setup only after both persistence endpoints below are deployed. If the feature is turned off, return an empty dish_types array and omit dishes_completed. Invalidate cached options when setup changes.

## 3. saveVendorOnboarding

Handle this request **before** ordinary step 2 validation. Continue using the existing token and company_login authentication. The app adds these automatically.

```json
{
  "step": 2,
  "section": "dishes_drinks",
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

- Resolve the vendor and tenant from the authenticated session. Never accept another vendor's ID from the payload.
- Add a migration for vendor-specific group, item and option storage, or equivalent structured storage. Enforce one group per type per vendor. Preserve display order, names, disabled rows and group-level selections.
- Validate against the stored cuisines. Validate the whole snapshot and replace it atomically. A repeated save must be idempotent. Missing groups or items in this explicit snapshot mean deletion. An empty array intentionally clears the menu. A missing dish_groups key on this subsection is a validation error.
- Ordinary saves without this section must preserve the menu and its completion state. If all food selections are removed, clear the menu and reset its completion state. Do not change existing cuisine, delivery, plan or offering validations.
- Require a known active type, at least one named item per supplied group, nonempty trimmed names, no case-insensitive duplicates within a type, boolean enabled flags, and unique option codes allowed for that type. Allow all items to be disabled. If an admin retires a type or option, retain historical data safely, omit inactive setup from editable snapshots, and exclude retired entries from public counts.
- Calculate counts on the server. Never trust a submitted count. Disabled names remain editable in vendor responses. Only enabled items contribute to displayed counts and any customer-facing menu. The example has two enabled items.

## 4. Return saved data and resume state

Return these fields in **data** from getVendorOnboarding and successful saveVendorOnboarding responses, retaining all existing fields. A successful subsection save must return the normalized groups, `dishes_completed: true` and `step_completed: 2`. Example for the request above:

```json
{
  "status": true,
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

For a new food vendor after ordinary step 2, return dishes_completed false and dish_groups [] until the subsection is saved. A relaunch then resumes on Dishes & Drinks. After saving, resume at Delivery or the first later incomplete step. Preserve true on ordinary edits while food remains selected. Backfill true for existing vendors already past Delivery. For non-food vendors skip this page and keep the five-step flow.

## 5. Validation and acceptance checks

Return HTTP 422 with localized field errors, using zero-based indexes in the submitted order. Never partially persist a rejected snapshot.

```json
{
  "status": false,
  "message": "Controleer de gerechten.",
  "errors": {
    "dish_groups.0.items.1.name": ["Deze naam staat al in de lijst."],
    "dish_groups.0.option_codes.0": ["Deze optie is niet beschikbaar voor dit gerecht."]
  }
}
```

Please test official cuisine only, custom cuisine only, drinks only, rentals only, no food, resume before and after menu save, disabled items after reload, rename, duplicate names, item deletion, group deletion, clearing the final group, invalid dietary combinations, two separate vendor accounts and a legacy Complete Profile save. Provide a staging response for each endpoint so mobile can verify the round trip.
