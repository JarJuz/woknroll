// Katalog cviků (česky). Fotky a anglický postup z free-exercise-db (public domain, github.com/yuhonas/free-exercise-db).
// id = složka v databázi (null = bez fotky). eq: posilovna | činky | doma. preg: ok | pozor | ne (v těhotenství).
// cardio: MET pro odhad spálených kalorií.
const DB_COMMIT = 'f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5';
export const DB_BASE = `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${DB_COMMIT}`;
export const imgUrl = (id, n = 0) => (id ? `${DB_BASE}/exercises/${id}/${n}.jpg` : null);

export const PARTS = [
  { id: 'hrudnik', label: 'Hrudník', emoji: '🫁' }, { id: 'zada', label: 'Záda', emoji: '🔙' },
  { id: 'ramena', label: 'Ramena', emoji: '🤷' }, { id: 'biceps', label: 'Biceps', emoji: '💪' },
  { id: 'triceps', label: 'Triceps', emoji: '🦾' }, { id: 'nohy', label: 'Nohy', emoji: '🦵' },
  { id: 'hyzde', label: 'Hýždě', emoji: '🍑' }, { id: 'lytka', label: 'Lýtka', emoji: '🦶' },
  { id: 'bricho', label: 'Břicho a střed', emoji: '🎯' }, { id: 'kardio', label: 'Kardio', emoji: '🏃' },
];

const E = (id, name, part, eq, preg = 'ok', extra = {}) => ({ id, key: id || name, name, part, eq, preg, ...extra });
export const EXERCISES = [
  // hrudník
  E('Barbell_Bench_Press_-_Medium_Grip', 'Bench press (velká činka)', 'hrudnik', 'posilovna', 'pozor'),
  E('Dumbbell_Bench_Press', 'Tlaky s jednoručkami na lavici', 'hrudnik', 'činky', 'pozor'),
  E('Barbell_Incline_Bench_Press_-_Medium_Grip', 'Bench press na šikmé lavici', 'hrudnik', 'posilovna', 'ok'),
  E('Incline_Dumbbell_Press', 'Tlaky s jednoručkami na šikmé lavici', 'hrudnik', 'činky', 'ok'),
  E('Pushups', 'Kliky', 'hrudnik', 'doma', 'ok'),
  E('Dips_-_Chest_Version', 'Kliky na bradlech (hrudník)', 'hrudnik', 'posilovna', 'pozor'),
  E('Dumbbell_Flyes', 'Rozpažování s jednoručkami', 'hrudnik', 'činky', 'pozor'),
  E('Cable_Crossover', 'Křížení kladek', 'hrudnik', 'posilovna', 'ok'),
  E('Butterfly', 'Peck deck (butterfly)', 'hrudnik', 'posilovna', 'ok'),
  // záda
  E('Pullups', 'Shyby nadhmatem', 'zada', 'posilovna', 'pozor'),
  E('Chin-Up', 'Shyby podhmatem', 'zada', 'posilovna', 'pozor'),
  E('Wide-Grip_Lat_Pulldown', 'Stahování horní kladky širokým úchopem', 'zada', 'posilovna', 'ok'),
  E('Close-Grip_Front_Lat_Pulldown', 'Stahování horní kladky úzkým úchopem', 'zada', 'posilovna', 'ok'),
  E('Seated_Cable_Rows', 'Přítahy spodní kladky vsedě', 'zada', 'posilovna', 'ok'),
  E('Bent_Over_Barbell_Row', 'Přítahy velké činky v předklonu', 'zada', 'posilovna', 'ne'),
  E('One-Arm_Dumbbell_Row', 'Přítahy jednoručky v předklonu', 'zada', 'činky', 'ok'),
  E('T-Bar_Row_with_Handle', 'Přítahy T-osy', 'zada', 'posilovna', 'ne'),
  E('Barbell_Deadlift', 'Mrtvý tah', 'zada', 'posilovna', 'ne'),
  E('Hyperextensions_Back_Extensions', 'Hyperextenze (spodní záda)', 'zada', 'posilovna', 'ne'),
  E('Face_Pull', 'Face pull (přítahy lana k obličeji)', 'ramena', 'posilovna', 'ok'),
  // ramena
  E('Standing_Military_Press', 'Tlaky velké činky nad hlavu vstoje', 'ramena', 'posilovna', 'pozor'),
  E('Seated_Dumbbell_Press', 'Tlaky jednoruček nad hlavu vsedě', 'ramena', 'činky', 'ok'),
  E('Arnold_Dumbbell_Press', 'Arnoldovy tlaky', 'ramena', 'činky', 'ok'),
  E('Side_Lateral_Raise', 'Upažování s jednoručkami', 'ramena', 'činky', 'ok'),
  E('Front_Dumbbell_Raise', 'Předpažování s jednoručkami', 'ramena', 'činky', 'ok'),
  E('Reverse_Flyes', 'Zapažování v předklonu (zadní ramena)', 'ramena', 'činky', 'pozor'),
  E('Dumbbell_Shrug', 'Krčení ramen s jednoručkami', 'ramena', 'činky', 'ok'),
  // biceps
  E('Dumbbell_Bicep_Curl', 'Bicepsový zdvih s jednoručkami', 'biceps', 'činky', 'ok'),
  E('Barbell_Curl', 'Bicepsový zdvih s velkou činkou', 'biceps', 'posilovna', 'ok'),
  E('Hammer_Curls', 'Kladivové zdvihy', 'biceps', 'činky', 'ok'),
  E('Preacher_Curl', 'Zdvihy na Scottově lavici', 'biceps', 'posilovna', 'ok'),
  E('Concentration_Curls', 'Koncentrovaný zdvih', 'biceps', 'činky', 'ok'),
  // triceps
  E('Triceps_Pushdown', 'Stahování kladky na triceps', 'triceps', 'posilovna', 'ok'),
  E('Triceps_Pushdown_-_Rope_Attachment', 'Stahování lana na triceps', 'triceps', 'posilovna', 'ok'),
  E('Close-Grip_Barbell_Bench_Press', 'Bench press úzkým úchopem', 'triceps', 'posilovna', 'pozor'),
  E('EZ-Bar_Skullcrusher', 'Francouzský tlak vleže', 'triceps', 'posilovna', 'pozor'),
  E('Standing_Dumbbell_Triceps_Extension', 'Francouzský tlak s jednoručkou nad hlavou', 'triceps', 'činky', 'ok'),
  E('Bench_Dips', 'Kliky na lavičce (triceps)', 'triceps', 'doma', 'ok'),
  // nohy
  E('Barbell_Squat', 'Dřep s velkou činkou', 'nohy', 'posilovna', 'pozor'),
  E('Goblet_Squat', 'Goblet dřep s jednoručkou', 'nohy', 'činky', 'ok'),
  E('Bodyweight_Squat', 'Dřep bez zátěže', 'nohy', 'doma', 'ok'),
  E('Leg_Press', 'Legpress', 'nohy', 'posilovna', 'ok'),
  E('Dumbbell_Lunges', 'Výpady s jednoručkami', 'nohy', 'činky', 'pozor'),
  E('Bodyweight_Walking_Lunge', 'Výpady v chůzi', 'nohy', 'doma', 'pozor'),
  E('Split_Squat_with_Dumbbells', 'Bulharský dřep', 'nohy', 'činky', 'pozor'),
  E('Dumbbell_Step_Ups', 'Výstupy na lavici', 'nohy', 'činky', 'ok'),
  E('Romanian_Deadlift', 'Rumunský mrtvý tah', 'nohy', 'posilovna', 'ne'),
  E('Leg_Extensions', 'Předkopávání na stroji', 'nohy', 'posilovna', 'ok'),
  E('Lying_Leg_Curls', 'Zakopávání vleže', 'nohy', 'posilovna', 'ne'),
  E('Seated_Leg_Curl', 'Zakopávání vsedě', 'nohy', 'posilovna', 'ok'),
  // hýždě
  E('Barbell_Hip_Thrust', 'Hip thrust s velkou činkou', 'hyzde', 'posilovna', 'pozor'),
  E('Barbell_Glute_Bridge', 'Hýžďový most s činkou', 'hyzde', 'posilovna', 'pozor'),
  E('Butt_Lift_Bridge', 'Hýžďový most bez zátěže', 'hyzde', 'doma', 'pozor'),
  E('Glute_Kickback', 'Zanožování (kickback)', 'hyzde', 'doma', 'ok'),
  E('Thigh_Abductor', 'Unožování na stroji (abduktor)', 'hyzde', 'posilovna', 'ok'),
  E('Cable_Hip_Adduction', 'Přinožování na kladce', 'hyzde', 'posilovna', 'ok'),
  // lýtka
  E('Standing_Calf_Raises', 'Výpony vstoje', 'lytka', 'posilovna', 'ok'),
  E('Seated_Calf_Raise', 'Výpony vsedě', 'lytka', 'posilovna', 'ok'),
  // břicho
  E('Plank', 'Prkno (plank)', 'bricho', 'doma', 'pozor'),
  E('Side_Bridge', 'Boční prkno', 'bricho', 'doma', 'ok'),
  E('Crunches', 'Zkracovačky (sedy-lehy)', 'bricho', 'doma', 'ne'),
  E('Cable_Crunch', 'Zkracovačky na kladce', 'bricho', 'posilovna', 'ne'),
  E('Hanging_Leg_Raise', 'Zvedání nohou ve visu', 'bricho', 'posilovna', 'ne'),
  E('Russian_Twist', 'Ruský twist', 'bricho', 'doma', 'ne'),
  E('Ab_Roller', 'Kolečko na břicho', 'bricho', 'doma', 'ne'),
  E('Dead_Bug', 'Dead bug (mrtvý brouk)', 'bricho', 'doma', 'pozor'),
  E('Mountain_Climbers', 'Horolezec', 'bricho', 'doma', 'pozor'),
  // kardio
  E('Running_Treadmill', 'Běh (pás / venku)', 'kardio', 'posilovna', 'pozor', { cardio: 9.8 }),
  E('Walking_Treadmill', 'Rychlá chůze', 'kardio', 'doma', 'ok', { cardio: 4.3 }),
  E('Bicycling_Stationary', 'Rotoped / kolo', 'kardio', 'posilovna', 'ok', { cardio: 7 }),
  E('Rowing_Stationary', 'Veslařský trenažér', 'kardio', 'posilovna', 'pozor', { cardio: 7 }),
  E('Elliptical_Trainer', 'Eliptický trenažér', 'kardio', 'posilovna', 'ok', { cardio: 5 }),
  E('Stairmaster', 'Schodiště (stepper)', 'kardio', 'posilovna', 'ok', { cardio: 9 }),
  E('Rope_Jumping', 'Švihadlo', 'kardio', 'doma', 'ne', { cardio: 11 }),
  E('One-Arm_Kettlebell_Swings', 'Kettlebell swing', 'kardio', 'činky', 'ne', { cardio: 9.8 }),
  E(null, 'Plavání', 'kardio', 'doma', 'ok', { cardio: 6 }),
  E(null, 'Jóga / protahování', 'kardio', 'doma', 'ok', { cardio: 2.5 }),
];
export const exByKey = (k) => EXERCISES.find((e) => e.key === k);
export const PREG_LABEL = { ok: '', pozor: '🤰 opatrně', ne: '🤰 nevhodné' };
export const PREG_NOTE = { pozor: 'V těhotenství opatrně: lehčí váha, bez zadržování dechu, od 2. trimestru ne dlouho vleže na zádech.', ne: 'V těhotenství se nedoporučuje (tlak na břicho, vleže na zádech, náraz nebo velká zátěž páteře).' };
// Odhad 1RM (Epley) – pro rekordy a graf pokroku
export const est1RM = (kg, reps) => (kg > 0 && reps > 0 ? kg * (1 + Math.min(reps, 12) / 30) : 0);
