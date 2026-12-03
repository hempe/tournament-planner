-- Tournament data cleanup (2026-12-03): facts into their fields, prices "35 € + Greenfee", names and texts in normal case.
-- Fields stay language-neutral (prices, times, course names); only the description is German.
-- Matches by the current names, so it runs the same on the local DB, the QS and (later) production. Safe to run again.
-- Needs the columns start_time / location / handicap_relevant from database/init.sql.

-- Damen- und Herrentag: both sentences are covered (Vorgabewirksam field, club rule line under the prices)
UPDATE events SET
    name = 'Damen- und Herrentag',
    price_members = '0 € + Greenfee',
    price_guests = '10 € + Greenfee',
    handicap_relevant = 1,
    description = NULL
WHERE name IN ('DAMEN UND HERRENTAG', 'Damen- und Herrentag') AND date >= '2026-11-01';

-- Gemischtes Turnier: all 8 start times in the field; the deadline sentence is the deadline field; one remark stays
UPDATE events SET
    name = 'Gemischtes Turnier',
    price_members = '0 € + Greenfee',
    price_guests = '10 € + Greenfee',
    start_time = '9:16, 9:24, 9:32, 9:40, 9:48 / 11:32, 11:40, 11:48',
    handicap_relevant = 1,
    description = 'Bitte bei der Anmeldung im Kommentar angeben, ob du lieber frühmorgens oder am späten Vormittag spielst.'
WHERE name IN ('GEMISCHTES TURNIER', 'Gemischtes Turnier') AND date >= '2026-11-01';

-- Copas: start, course and prices into the fields; the evening is the linked dinner (own card with registration);
-- what the price includes stays as one German sentence
UPDATE events SET
    name = 'Copa de Gran Canaria in Meloneras (Weihnachtsturnier)',
    start_time = '9:32',
    location = 'Meloneras'
WHERE name IN ('COPA DE GRAN CANARIA IN MELONERAS (WEIHNACHTSTURNIER)', 'Copa de Gran Canaria in Meloneras (Weihnachtsturnier)');

UPDATE events SET
    name = 'Copa de Salobre (Neujahrsturnier)',
    start_time = '9:32',
    location = 'Salobre'
WHERE name IN ('COPA DE SALOBRE (NEUJAHRSTURNIER)', 'Copa de Salobre (Neujahrsturnier)');

UPDATE events SET
    name = 'Copa de Anfi Tauro (Karnevalsturnier)',
    start_time = '9:32',
    location = 'Anfi Tauro'
WHERE name IN ('COPA DE ANFI TAURO (KARNEVALSTURNIER)', 'Copa de Anfi Tauro (Karnevalsturnier)');

UPDATE events SET
    price_members = '35 € + Greenfee',
    price_guests = '70 € + Greenfee',
    handicap_relevant = 1,
    description = 'Im Turnierpreis sind das 3-Gänge-Menü und die Getränke enthalten.'
WHERE name LIKE 'Copa de %';
