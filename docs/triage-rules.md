# Triage rules (T-019)

These fixed rules run before any AI model, on the patient's own words in Egyptian Arabic or English. Source: `src/lib/triage-rules.ts`. Tests: `tests/unit/triage-rules.test.ts`.

- An **emergency** found here is answered at once with the ER advice (go to the nearest emergency room or call 123). The model is not called, and online booking is blocked for 24 hours (T-034).
- Otherwise the model routes the patient, but it can never give a lower urgency than these rules found.
- A phrase right after a negation ("مفيش", "مش", "no", "without"…) does not count, so "مفيش ألم في صدري" stays routine.
- Babies under 1 and adults 75 or older with a fever or any warning sign are at least urgent.
- Spelling is normalised first (أ/إ/آ → ا, ة → ه, ى → ي, Arabic-Indic digits → 0-9).

Every rule needs review by a clinician before go-live. Adding a phrase is a one-line change plus a test.

| Rule | Urgency | Specialty | Example phrases |
|---|---|---|---|
| Chest pain | emergency | Cardiology | الم في صدري / وجع في صدري / صدري واجعني / وجع صدر / الم صدر |
| Shortness of breath | emergency | - | مش عارف اتنفس / مش قادر اتنفس / مش قادره اتنفس / نفسي مقطوع / ضيق تنفس |
| Possible stroke signs | emergency | Neurology | بوقي معوج / وشي معوج / بوقه معوج / بوقها معوج / وشه معوج |
| Loss of consciousness | emergency | - | اغمي عليه / اغمي علي / اغمى عليا / اغمي عليا / فقد الوعي |
| Seizure | emergency | Neurology | تشنج / تشنجات / جاتله كهربا / جاله صرع / نوبه صرع |
| Significant bleeding | emergency | - | نزيف جامد / نزيف شديد / بينزف كتير / الدم مش بيقف / بترجع دم |
| Sudden severe headache | emergency | Neurology | اسوا صداع / اوحش صداع / صداع فجاه / صداع مفاجئ / صداع زي الخبطه |
| Self-harm risk | emergency | Psychiatry | عايز اموت / عايزه اموت / هموت نفسي / انتحر / انتحار |
| Severe allergic reaction | emergency | - | زوري بيقفل / زوري قفل / وشي ورم / شفايفي ورمت / لساني ورم |
| Bleeding in pregnancy | emergency | Gynecology | حامل / حمل / pregnant **and** نزيف / دم / bleeding |
| Very high glucose with symptoms | urgent | Endocrinology | السكر عالي / سكر عالي / السكر 400 **and** مش بشوف / زغلله / تعبان |
| High fever | urgent | - | سخونيه عاليه / حراره عاليه / حرارتي 39 / حرارتي 40 / حراره 39 |
| Severe pain | urgent | - | الم شديد / وجع شديد / وجع فظيع / وجع مش طبيعي / مش قادر استحمل |
| Possible dehydration | urgent | - | مش قادر اشرب / بيرجع كل حاجه / بترجع كل حاجه / مبطلش ترجيع / مش بيعمل حمام |
