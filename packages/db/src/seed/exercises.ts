import type { EquipmentType, MuscleGroup } from '@fitness/core'

/**
 * Built-in exercise library. Garmin aliases use the FIT exercise taxonomy:
 * 'garmin:{CATEGORY}/{NAME}' for exact matches and 'garmin:{CATEGORY}/*' as a
 * category-level fallback. Wrong or missing mappings are recoverable — the
 * import mapping UI lets the user re-map, and user aliases always win.
 */
export interface SeedExercise {
  name: string
  equipment: EquipmentType
  primary: MuscleGroup[]
  secondary: MuscleGroup[]
  bodyweight?: boolean
  garminAliases?: string[]
  /** Extra search terms so alternate names find this exercise. */
  keywords?: string[]
}

export const SEED_EXERCISES: SeedExercise[] = [
  // ── Chest ────────────────────────────────────────────────────────────────
  {
    name: 'Barbell Bench Press',
    equipment: 'barbell',
    primary: ['chest'],
    secondary: ['triceps', 'front_delts'],
    garminAliases: ['garmin:BENCH_PRESS/BARBELL_BENCH_PRESS', 'garmin:BENCH_PRESS/*'],
  },
  {
    name: 'Incline Barbell Bench Press',
    equipment: 'barbell',
    primary: ['chest'],
    secondary: ['triceps', 'front_delts'],
    garminAliases: ['garmin:BENCH_PRESS/INCLINE_BARBELL_BENCH_PRESS'],
  },
  {
    name: 'Dumbbell Bench Press',
    equipment: 'dumbbell',
    primary: ['chest'],
    secondary: ['triceps', 'front_delts'],
    garminAliases: ['garmin:BENCH_PRESS/DUMBBELL_BENCH_PRESS'],
  },
  {
    name: 'Incline Dumbbell Bench Press',
    equipment: 'dumbbell',
    primary: ['chest'],
    secondary: ['triceps', 'front_delts'],
    garminAliases: ['garmin:BENCH_PRESS/INCLINE_DUMBBELL_BENCH_PRESS'],
  },
  {
    name: 'Close-Grip Bench Press',
    equipment: 'barbell',
    primary: ['triceps'],
    secondary: ['chest', 'front_delts'],
    garminAliases: ['garmin:BENCH_PRESS/CLOSE_GRIP_BARBELL_BENCH_PRESS'],
  },
  {
    name: 'Machine Chest Press',
    equipment: 'machine',
    primary: ['chest'],
    secondary: ['triceps', 'front_delts'],
  },
  {
    name: 'Push-Up',
    equipment: 'bodyweight',
    primary: ['chest'],
    secondary: ['triceps', 'front_delts', 'abs'],
    bodyweight: true,
    garminAliases: ['garmin:PUSH_UP/PUSH_UP', 'garmin:PUSH_UP/*'],
  },
  {
    name: 'Dumbbell Flye',
    equipment: 'dumbbell',
    primary: ['chest'],
    secondary: ['front_delts'],
    garminAliases: ['garmin:FLYE/DUMBBELL_FLYE', 'garmin:FLYE/*'],
  },
  {
    name: 'Cable Flye',
    equipment: 'cable',
    primary: ['chest'],
    secondary: ['front_delts'],
    garminAliases: ['garmin:FLYE/CABLE_CROSSOVER'],
  },
  {
    name: 'Chest Dip',
    equipment: 'bodyweight',
    primary: ['chest'],
    secondary: ['triceps', 'front_delts'],
    bodyweight: true,
  },

  // ── Back ─────────────────────────────────────────────────────────────────
  {
    name: 'Barbell Row',
    equipment: 'barbell',
    primary: ['upper_back', 'lats'],
    secondary: ['biceps', 'rear_delts', 'lower_back'],
    garminAliases: ['garmin:ROW/BENT_OVER_ROW_WITH_BARBELL', 'garmin:ROW/*'],
  },
  {
    name: 'Dumbbell Row',
    equipment: 'dumbbell',
    primary: ['upper_back', 'lats'],
    secondary: ['biceps', 'rear_delts'],
    garminAliases: ['garmin:ROW/ONE_ARM_BENT_OVER_ROW'],
  },
  {
    name: 'Seated Cable Row',
    equipment: 'cable',
    primary: ['upper_back', 'lats'],
    secondary: ['biceps', 'rear_delts'],
    garminAliases: ['garmin:ROW/SEATED_CABLE_ROW'],
  },
  {
    name: 'T-Bar Row',
    equipment: 'barbell',
    primary: ['upper_back', 'lats'],
    secondary: ['biceps', 'rear_delts'],
    garminAliases: ['garmin:ROW/T_BAR_ROW'],
  },
  {
    name: 'Machine Row',
    equipment: 'machine',
    primary: ['upper_back', 'lats'],
    secondary: ['biceps', 'rear_delts'],
  },
  {
    name: 'Pull-Up',
    equipment: 'bodyweight',
    primary: ['lats'],
    secondary: ['biceps', 'upper_back'],
    bodyweight: true,
    garminAliases: ['garmin:PULL_UP/PULL_UP', 'garmin:PULL_UP/*'],
  },
  {
    name: 'Chin-Up',
    equipment: 'bodyweight',
    primary: ['lats', 'biceps'],
    secondary: ['upper_back'],
    bodyweight: true,
    garminAliases: ['garmin:PULL_UP/CHIN_UP'],
  },
  {
    name: 'Lat Pulldown',
    equipment: 'cable',
    primary: ['lats'],
    secondary: ['biceps', 'upper_back'],
    garminAliases: ['garmin:PULL_UP/LAT_PULLDOWN'],
  },
  {
    name: 'Straight-Arm Pulldown',
    equipment: 'cable',
    primary: ['lats'],
    secondary: ['triceps'],
  },
  {
    name: 'Back Extension',
    equipment: 'bodyweight',
    primary: ['lower_back'],
    secondary: ['glutes', 'hamstrings'],
    bodyweight: true,
    garminAliases: ['garmin:HYPEREXTENSION/BACK_EXTENSION_WITH_OPPOSITE_ARM_AND_LEG_REACH', 'garmin:HYPEREXTENSION/*'],
  },

  // ── Shoulders ────────────────────────────────────────────────────────────
  {
    name: 'Overhead Press',
    equipment: 'barbell',
    primary: ['front_delts', 'side_delts'],
    secondary: ['triceps', 'traps'],
    garminAliases: [
      'garmin:SHOULDER_PRESS/OVERHEAD_BARBELL_PRESS',
      'garmin:SHOULDER_PRESS/MILITARY_PRESS',
      'garmin:SHOULDER_PRESS/*',
    ],
    keywords: ['strict press', 'strict shoulder press', 'barbell shoulder press', 'military press', 'ohp'],
  },
  {
    name: 'Seated Dumbbell Shoulder Press',
    equipment: 'dumbbell',
    primary: ['front_delts', 'side_delts'],
    secondary: ['triceps'],
    garminAliases: ['garmin:SHOULDER_PRESS/SEATED_DUMBBELL_SHOULDER_PRESS'],
  },
  {
    name: 'Arnold Press',
    equipment: 'dumbbell',
    primary: ['front_delts', 'side_delts'],
    secondary: ['triceps'],
    garminAliases: ['garmin:SHOULDER_PRESS/ARNOLD_PRESS'],
  },
  {
    name: 'Machine Shoulder Press',
    equipment: 'machine',
    primary: ['front_delts', 'side_delts'],
    secondary: ['triceps'],
  },
  {
    name: 'Dumbbell Lateral Raise',
    equipment: 'dumbbell',
    primary: ['side_delts'],
    secondary: [],
    garminAliases: ['garmin:LATERAL_RAISE/STANDING_LATERAL_RAISE', 'garmin:LATERAL_RAISE/*'],
  },
  {
    name: 'Cable Lateral Raise',
    equipment: 'cable',
    primary: ['side_delts'],
    secondary: [],
    garminAliases: ['garmin:LATERAL_RAISE/CABLE_DIAGONAL_RAISE'],
  },
  {
    name: 'Rear Delt Flye',
    equipment: 'dumbbell',
    primary: ['rear_delts'],
    secondary: ['upper_back'],
    garminAliases: ['garmin:LATERAL_RAISE/BENT_OVER_LATERAL_RAISE'],
  },
  {
    name: 'Face Pull',
    equipment: 'cable',
    primary: ['rear_delts'],
    secondary: ['traps', 'upper_back'],
    garminAliases: ['garmin:ROW/FACE_PULL'],
  },
  {
    name: 'Front Raise',
    equipment: 'dumbbell',
    primary: ['front_delts'],
    secondary: [],
    garminAliases: ['garmin:LATERAL_RAISE/FRONT_RAISE'],
  },
  {
    name: 'Barbell Shrug',
    equipment: 'barbell',
    primary: ['traps'],
    secondary: ['forearms'],
    garminAliases: ['garmin:SHRUG/BARBELL_SHRUG', 'garmin:SHRUG/*'],
  },
  {
    name: 'Dumbbell Shrug',
    equipment: 'dumbbell',
    primary: ['traps'],
    secondary: ['forearms'],
    garminAliases: ['garmin:SHRUG/DUMBBELL_SHRUG'],
  },

  // ── Biceps ───────────────────────────────────────────────────────────────
  {
    name: 'Barbell Curl',
    equipment: 'barbell',
    primary: ['biceps'],
    secondary: ['forearms'],
    garminAliases: ['garmin:CURL/BARBELL_BICEPS_CURL', 'garmin:CURL/*'],
  },
  {
    name: 'Dumbbell Curl',
    equipment: 'dumbbell',
    primary: ['biceps'],
    secondary: ['forearms'],
    garminAliases: [
      'garmin:CURL/DUMBBELL_BICEPS_CURL',
      'garmin:CURL/STANDING_DUMBBELL_BICEPS_CURL',
      'garmin:CURL/ALTERNATING_DUMBBELL_BICEPS_CURL',
    ],
  },
  {
    name: 'Hammer Curl',
    equipment: 'dumbbell',
    primary: ['biceps', 'forearms'],
    secondary: [],
    garminAliases: ['garmin:CURL/HAMMER_CURL'],
  },
  {
    name: 'EZ-Bar Curl',
    equipment: 'barbell',
    primary: ['biceps'],
    secondary: ['forearms'],
    garminAliases: ['garmin:CURL/EZ_BAR_CURL'],
  },
  {
    name: 'Preacher Curl',
    equipment: 'barbell',
    primary: ['biceps'],
    secondary: ['forearms'],
    garminAliases: ['garmin:CURL/EZ_BAR_PREACHER_CURL', 'garmin:CURL/PREACHER_CURL_WITH_CABLE'],
  },
  {
    name: 'Cable Curl',
    equipment: 'cable',
    primary: ['biceps'],
    secondary: ['forearms'],
    garminAliases: ['garmin:CURL/CABLE_BICEPS_CURL'],
  },
  {
    name: 'Incline Dumbbell Curl',
    equipment: 'dumbbell',
    primary: ['biceps'],
    secondary: ['forearms'],
    garminAliases: ['garmin:CURL/INCLINE_DUMBBELL_BICEPS_CURL'],
  },

  // ── Triceps ──────────────────────────────────────────────────────────────
  {
    name: 'Triceps Pushdown',
    equipment: 'cable',
    primary: ['triceps'],
    secondary: [],
    garminAliases: [
      'garmin:TRICEPS_EXTENSION/CABLE_ROPE_PUSH_DOWN',
      'garmin:TRICEPS_EXTENSION/TRICEPS_PRESSDOWN',
    ],
  },
  {
    name: 'Overhead Triceps Extension',
    equipment: 'dumbbell',
    primary: ['triceps'],
    secondary: [],
    garminAliases: [
      'garmin:TRICEPS_EXTENSION/OVERHEAD_DUMBBELL_TRICEPS_EXTENSION',
      'garmin:TRICEPS_EXTENSION/*',
    ],
  },
  {
    name: 'Skull Crusher',
    equipment: 'barbell',
    primary: ['triceps'],
    secondary: [],
    garminAliases: ['garmin:TRICEPS_EXTENSION/LYING_EZ_BAR_TRICEPS_EXTENSION'],
  },
  {
    name: 'Triceps Dip',
    equipment: 'bodyweight',
    primary: ['triceps'],
    secondary: ['chest', 'front_delts'],
    bodyweight: true,
    garminAliases: ['garmin:TRICEPS_EXTENSION/BENCH_DIP'],
  },

  // ── Quads / squat patterns ───────────────────────────────────────────────
  {
    name: 'Barbell Back Squat',
    equipment: 'barbell',
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings', 'lower_back', 'abs'],
    garminAliases: ['garmin:SQUAT/BARBELL_BACK_SQUAT', 'garmin:SQUAT/*'],
  },
  {
    name: 'Front Squat',
    equipment: 'barbell',
    primary: ['quads'],
    secondary: ['glutes', 'abs'],
    garminAliases: ['garmin:SQUAT/BARBELL_FRONT_SQUAT'],
  },
  {
    name: 'Goblet Squat',
    equipment: 'dumbbell',
    primary: ['quads', 'glutes'],
    secondary: ['abs'],
    garminAliases: ['garmin:SQUAT/GOBLET_SQUAT'],
  },
  {
    name: 'Leg Press',
    equipment: 'machine',
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings'],
    garminAliases: ['garmin:SQUAT/LEG_PRESS', 'garmin:SQUAT/SLED_LEG_PRESS'],
  },
  {
    name: 'Hack Squat',
    equipment: 'machine',
    primary: ['quads'],
    secondary: ['glutes'],
    garminAliases: ['garmin:SQUAT/BARBELL_HACK_SQUAT'],
  },
  {
    name: 'Bulgarian Split Squat',
    equipment: 'dumbbell',
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings'],
    garminAliases: ['garmin:LUNGE/DUMBBELL_BULGARIAN_SPLIT_SQUAT'],
  },
  {
    name: 'Walking Lunge',
    equipment: 'dumbbell',
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings'],
    garminAliases: ['garmin:LUNGE/WALKING_LUNGE', 'garmin:LUNGE/*'],
  },
  {
    name: 'Leg Extension',
    equipment: 'machine',
    primary: ['quads'],
    secondary: [],
    garminAliases: ['garmin:SQUAT/LEG_EXTENSIONS'],
  },

  // ── Hamstrings / hinge patterns ──────────────────────────────────────────
  {
    name: 'Deadlift',
    equipment: 'barbell',
    primary: ['hamstrings', 'glutes', 'lower_back'],
    secondary: ['quads', 'traps', 'forearms', 'lats'],
    garminAliases: ['garmin:DEADLIFT/BARBELL_DEADLIFT', 'garmin:DEADLIFT/*'],
  },
  {
    name: 'Romanian Deadlift',
    equipment: 'barbell',
    primary: ['hamstrings', 'glutes'],
    secondary: ['lower_back'],
    garminAliases: [
      'garmin:DEADLIFT/BARBELL_STRAIGHT_LEG_DEADLIFT',
      'garmin:DEADLIFT/ROMANIAN_DEADLIFT',
    ],
  },
  {
    name: 'Sumo Deadlift',
    equipment: 'barbell',
    primary: ['glutes', 'hamstrings', 'quads'],
    secondary: ['lower_back', 'traps'],
    garminAliases: ['garmin:DEADLIFT/SUMO_DEADLIFT'],
  },
  {
    name: 'Trap Bar Deadlift',
    equipment: 'barbell',
    primary: ['quads', 'glutes', 'hamstrings'],
    secondary: ['lower_back', 'traps'],
    garminAliases: ['garmin:DEADLIFT/TRAP_BAR_DEADLIFT'],
  },
  {
    name: 'Dumbbell Romanian Deadlift',
    equipment: 'dumbbell',
    primary: ['hamstrings', 'glutes'],
    secondary: ['lower_back'],
    garminAliases: ['garmin:DEADLIFT/DUMBBELL_DEADLIFT'],
  },
  {
    name: 'Lying Leg Curl',
    equipment: 'machine',
    primary: ['hamstrings'],
    secondary: [],
    garminAliases: ['garmin:LEG_CURL/LEG_CURL', 'garmin:LEG_CURL/*'],
  },
  {
    name: 'Seated Leg Curl',
    equipment: 'machine',
    primary: ['hamstrings'],
    secondary: [],
    garminAliases: ['garmin:LEG_CURL/SEATED_LEG_CURL'],
  },
  {
    name: 'Good Morning',
    equipment: 'barbell',
    primary: ['hamstrings', 'lower_back'],
    secondary: ['glutes'],
    garminAliases: ['garmin:LEG_CURL/GOOD_MORNING'],
  },

  // ── Glutes ───────────────────────────────────────────────────────────────
  {
    name: 'Barbell Hip Thrust',
    equipment: 'barbell',
    primary: ['glutes'],
    secondary: ['hamstrings'],
    garminAliases: ['garmin:HIP_RAISE/BARBELL_HIP_THRUST_ON_FLOOR', 'garmin:HIP_RAISE/*'],
  },
  {
    name: 'Glute Bridge',
    equipment: 'bodyweight',
    primary: ['glutes'],
    secondary: ['hamstrings'],
    bodyweight: true,
    garminAliases: ['garmin:HIP_RAISE/BRIDGE_WITH_LEG_EXTENSION'],
  },
  {
    name: 'Cable Kickback',
    equipment: 'cable',
    primary: ['glutes'],
    secondary: ['hamstrings'],
  },

  // ── Calves ───────────────────────────────────────────────────────────────
  {
    name: 'Standing Calf Raise',
    equipment: 'machine',
    primary: ['calves'],
    secondary: [],
    garminAliases: ['garmin:CALF_RAISE/STANDING_CALF_RAISE', 'garmin:CALF_RAISE/*'],
  },
  {
    name: 'Seated Calf Raise',
    equipment: 'machine',
    primary: ['calves'],
    secondary: [],
    garminAliases: ['garmin:CALF_RAISE/SEATED_CALF_RAISE'],
  },

  // ── Core ─────────────────────────────────────────────────────────────────
  {
    name: 'Plank',
    equipment: 'bodyweight',
    primary: ['abs'],
    secondary: ['obliques'],
    bodyweight: true,
    garminAliases: ['garmin:PLANK/PLANK', 'garmin:PLANK/*'],
  },
  {
    name: 'Crunch',
    equipment: 'bodyweight',
    primary: ['abs'],
    secondary: [],
    bodyweight: true,
    garminAliases: ['garmin:CRUNCH/CRUNCH', 'garmin:CRUNCH/*'],
  },
  {
    name: 'Sit-Up',
    equipment: 'bodyweight',
    primary: ['abs'],
    secondary: [],
    bodyweight: true,
    garminAliases: ['garmin:SIT_UP/SIT_UP', 'garmin:SIT_UP/*'],
  },
  {
    name: 'Hanging Leg Raise',
    equipment: 'bodyweight',
    primary: ['abs'],
    secondary: ['obliques', 'forearms'],
    bodyweight: true,
    garminAliases: ['garmin:LEG_RAISE/HANGING_LEG_RAISE', 'garmin:LEG_RAISE/*'],
  },
  {
    name: 'Cable Crunch',
    equipment: 'cable',
    primary: ['abs'],
    secondary: [],
    garminAliases: ['garmin:CRUNCH/CABLE_CRUNCH'],
  },
  {
    name: 'Ab Wheel Rollout',
    equipment: 'other',
    primary: ['abs'],
    secondary: ['obliques', 'lats'],
    bodyweight: true,
  },
  {
    name: 'Russian Twist',
    equipment: 'bodyweight',
    primary: ['obliques'],
    secondary: ['abs'],
    bodyweight: true,
    garminAliases: ['garmin:CORE/RUSSIAN_TWIST'],
  },

  // ── Forearms / carries / misc ────────────────────────────────────────────
  {
    name: 'Wrist Curl',
    equipment: 'barbell',
    primary: ['forearms'],
    secondary: [],
    garminAliases: ['garmin:CURL/WRIST_CURL'],
  },
  {
    name: "Farmer's Carry",
    equipment: 'dumbbell',
    primary: ['forearms', 'traps'],
    secondary: ['abs', 'full_body'],
    garminAliases: ['garmin:CARRY/FARMERS_WALK', 'garmin:CARRY/*'],
  },
  {
    name: 'Kettlebell Swing',
    equipment: 'kettlebell',
    primary: ['glutes', 'hamstrings'],
    secondary: ['lower_back', 'full_body'],
    garminAliases: ['garmin:HIP_SWING/SINGLE_ARM_KETTLEBELL_SWING', 'garmin:HIP_SWING/*'],
  },
  {
    name: 'Power Clean',
    equipment: 'barbell',
    primary: ['full_body'],
    secondary: ['quads', 'glutes', 'traps'],
    garminAliases: ['garmin:OLYMPIC_LIFT/POWER_CLEAN'],
    keywords: ['olympic', 'oly'],
  },
  {
    name: 'Clean',
    equipment: 'barbell',
    primary: ['full_body'],
    secondary: ['quads', 'glutes', 'traps', 'hamstrings'],
    garminAliases: ['garmin:OLYMPIC_LIFT/CLEAN', 'garmin:OLYMPIC_LIFT/*'],
    keywords: ['squat clean', 'olympic', 'oly'],
  },
  {
    name: 'Clean and Jerk',
    equipment: 'barbell',
    primary: ['full_body'],
    secondary: ['quads', 'glutes', 'traps', 'front_delts'],
    garminAliases: ['garmin:OLYMPIC_LIFT/CLEAN_AND_JERK', 'garmin:OLYMPIC_LIFT/CLEAN_AND_PRESS'],
    keywords: ['olympic', 'oly', 'c&j', 'cj'],
  },
  {
    name: 'Snatch',
    equipment: 'barbell',
    primary: ['full_body'],
    secondary: ['quads', 'glutes', 'traps', 'side_delts', 'hamstrings'],
    garminAliases: ['garmin:OLYMPIC_LIFT/SNATCH', 'garmin:OLYMPIC_LIFT/POWER_SNATCH'],
    keywords: ['olympic', 'oly', 'power snatch', 'squat snatch'],
  },
  {
    name: 'Overhead Squat',
    equipment: 'barbell',
    primary: ['quads', 'glutes'],
    secondary: ['abs', 'side_delts', 'upper_back'],
    keywords: ['olympic', 'oly', 'ohs'],
  },
  {
    name: 'Push Press',
    equipment: 'barbell',
    primary: ['front_delts', 'side_delts'],
    secondary: ['triceps', 'traps', 'quads'],
    garminAliases: ['garmin:SHOULDER_PRESS/PUSH_PRESS'],
    keywords: ['overhead', 'shoulder press'],
  },
]
