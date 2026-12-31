/** The names and what they are for, shared with the add-on's own description of itself. */
export const TOOLS = {
  training_overview: { title: 'Training overview', description: 'The state of their training now: this week, strength change, sets by muscle in the last 7 days, the next best to beat, what is planned and the latest workouts. A good first look.' },
  list_workouts: { title: 'List workouts', description: 'Workouts newest first, optionally between two dates or matching some words. Gives ids for get_workout.' },
  get_workout: { title: 'Look at a workout', description: 'Everything done in one workout, set by set, with notes. By id or by day; the latest one if neither is given.' },
  exercise_history: { title: 'Exercise history', description: 'One exercise over time: every session set by set, the best, the change over time and the next target.' },
  strength_progress: { title: 'Strength progress', description: 'How much stronger they are over a month, three months or all time: overall, by body part and by exercise.' },
  personal_bests: { title: 'Personal bests', description: 'The best they have done on each exercise, newest first.' },
  weekly_training: { title: 'Weekly training', description: 'Week by week: sessions and sets for each muscle. For judging how much and how evenly they train.' },
  plan_and_templates: { title: 'Plan and templates', description: 'What is planned for the next two weeks, and every workout template with its exercises, sets and reps.' },
  body_measurements: { title: 'Body measurements', description: 'Body weight and tape measurements over time.' },
  how_to_do_exercise: { title: 'How to do an exercise', description: 'Steps, the main cue, tips and breathing for any of 549 exercises.' },
} as const;
