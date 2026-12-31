import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import * as look from './answers';
import { TOOLS } from './tools';

declare const VERSION: string;

const server = new McpServer({ name: 'iron-forge', title: 'Iron Forge', version: VERSION }, {
  instructions: "Iron Forge is the person's own gym log, kept on this PC in step with their phone. Look things up here whenever they ask about their training, a lift, their plan or their progress; training_overview is a good first look. It is read-only: to change a workout, template or plan they use the Iron Forge app.",
});

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const some = (most: number) => z.number().int().min(1).max(most).optional();

function tool<S extends z.ZodRawShape>(name: keyof typeof TOOLS, inputSchema: S, answer: (a: any) => string): void {
  const { title, description } = TOOLS[name];
  server.registerTool(name, { title, description, inputSchema, annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, (async (a: any) => {
    try {
      return { content: [{ type: 'text' as const, text: answer(a ?? {}) }] };
    } catch (e: any) {
      const why = e instanceof look.NotReady ? e.message : `Iron Forge's data couldn't be read: ${e?.message ?? e}`;
      return { content: [{ type: 'text' as const, text: why }], isError: !(e instanceof look.NotReady) };
    }
  }) as any);
}

const exercise = z.string().min(1).describe('The exercise, by name or part of it, such as "bench press"');
tool('training_overview', {}, () => look.overview());
tool('list_workouts', { from: day.optional().describe('First day, YYYY-MM-DD'), to: day.optional().describe('Last day, YYYY-MM-DD'), search: z.string().optional().describe('Words in the name, notes or exercises'), limit: some(200), skip: z.number().int().min(0).optional() }, look.listWorkouts);
tool('get_workout', { id: z.string().optional().describe('An id from list_workouts'), date: day.optional().describe('The day it was done, YYYY-MM-DD') }, look.getWorkouts);
tool('exercise_history', { exercise, limit: some(200).describe('How many sessions to list, 15 if left out') }, a => look.exerciseHistory(a));
tool('strength_progress', { range: z.enum(['month', 'quarter', 'all']).optional().describe('quarter if left out') }, a => look.strengthProgress(a));
tool('personal_bests', { search: z.string().optional().describe('Part of an exercise name') }, look.personalBests);
tool('weekly_training', { weeks: some(104).describe('How many weeks back, 8 if left out') }, a => look.weeklyTraining(a));
tool('plan_and_templates', {}, () => look.planAndTemplates());
tool('body_measurements', { limit: some(500) }, look.bodyMeasurements);
tool('how_to_do_exercise', { exercise }, look.howTo);

server.connect(new StdioServerTransport());
