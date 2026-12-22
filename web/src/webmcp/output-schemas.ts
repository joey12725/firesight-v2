// What each tool returns, as the JSON Schema WebMCP takes from Chrome 159 on. The spec
// lets an agent reject a result that does not validate, so these are promises: they name
// the top-level fields and state a type only where it always holds (null included), they
// describe refusals as well as successes, and they never forbid extra fields. The unit
// tests check every result they see against them.
import type { JsonSchema } from '@/assistant/agent/validate-input';

type Fields = Record<string, JsonSchema>;
export type OutputSchema = JsonSchema & { type: 'object' };

const text: JsonSchema = { type: 'string' };
const number: JsonSchema = { type: 'number' };
const maybeNumber: JsonSchema = { type: ['number', 'null'] };
const maybeText: JsonSchema = { type: ['string', 'null'] };
const flag: JsonSchema = { type: 'boolean' };
const object: JsonSchema = { type: 'object' };
const maybeObject: JsonSchema = { type: ['object', 'null'] };
const list = (items?: JsonSchema): JsonSchema => ({ type: 'array', ...(items ? { items } : {}) });
const record = (properties: Fields): JsonSchema => ({ type: 'object', properties });
const probability: JsonSchema = { ...record({ p: maybeNumber, lo: maybeNumber, hi: maybeNumber }), description: 'A probability with its 95% interval.' };
const spread = record({ p10: maybeNumber, p50: maybeNumber, p90: maybeNumber });
const plan = record({ id: text, name: text });
const validation = record({ can_run: flag, errors: list(), warnings: list() });
const scenario = record({ id: text, name: text, enabled: flag });

/** The fields every tool shares, and one tool's own. */
const result = (fields: Fields): OutputSchema => ({
  type: 'object',
  properties: {
    ok: { type: 'boolean', description: 'False when the call was refused or failed: then only error (and what helps to fix it) is there.' },
    error: record({ code: text, message: text }),
    ...fields,
  },
  required: ['ok'],
});

export const OUTPUT_SCHEMAS: Record<string, OutputSchema> = {
  get_app_state: result({ app: text, agent_access: record({ mode: text, status: text, changes: text }), ready: flag, plan: maybeObject, view: record({ active: text, available: list(record({ id: text, label: text })) }), run: object, saved_plans: list(plan), demos: list(record({ slug: text, title: text, summary: text })), signed_in: flag, next: text }),
  get_guide: result({ topic: text, guide: text, topics: list(text) }),
  open_demo: result({ plan, validation, next: text }),
  create_plan: result({ plan, validation, next: text }),
  open_plan: result({ plan, already_open: flag, validation, next: text }),
  get_plan: result({ today: text, plan: object, derived: object, preview: maybeObject, validation: object, scenarios: list(), run_settings: object }),
  get_schema: result({ name: text, doc: maybeText, kind: text, fields: list(object), nested: list(object) }),
  edit_plan: result({ status: text, applied_ops: number, validation: object, note: text, undo: text, next: text }),
  run_simulation: result({ run_id: text, seed: number, paths: number, success: probability, home_sale: probability, fi: probability, depletion: probability, fi_age: spread, retirement_age: spread, terminal_net_worth: spread, by_age: object, spending_delivery: object, failure_causes: list(object), trace_paths: object, notes: text }),
  try_scenario: result({ scenario: text, paths: number, base_run_id: text, scenario_run_id: text, comparison: { ...object, description: 'B (the scenario) minus A (the plan), on the same simulated lives.' }, scenario_detail: object, base_detail: object, saved_scenario: record({ saved: flag }) }),
  rank_levers: result({ metric: text, unit: text, plan_value: maybeNumber, paths: number, levers: list(object), note: text }),
  solve: result({ variable: text, unit: text, target_metric: text, target_value: number, status: text, value: maybeNumber, tolerance: maybeNumber, closest: maybeObject, evaluations: list(object), note: text }),
  sweep: result({ metric: text, unit: text, x: object, y: maybeObject, cells: list(list(maybeNumber)), cells_layout: text, paths: number }),
  inspect_life: result({ run_id: text, path: number, one_life_of: number, units: text, table: object, events: list(object), scalars: object }),
  explain_tax: result({ run_id: text, path: number, year: number, dollars: text, price_level: maybeNumber, lines: list(object) }),
  lookup_cost_of_living: result({ found: flag, from: text, to: text, factors: object, relocate_cost_of_living: object, note: text }),
  show_view: result({ view: text, label: text, url: text, life_path: number, next: text }),
  get_results: result({ plan, complete: flag, seed: number, lives: number, success: probability, home_sale: maybeNumber, fi: probability, depletion: probability, fi_age: spread, retirement_age: spread, terminal_net_worth: spread, spending: object, plan_facts: object, scenarios: list(object), view: text, notes: text }),
  odds_from_here: result({
    plan,
    complete: flag,
    lives: number,
    at: record({ age: number, savings: number, work: text }),
    held: { type: ['object', 'null'], properties: { p: maybeNumber, lo: maybeNumber, hi: maybeNumber }, description: 'Share of the lives that stood there whose plan held, with its 95% interval. Null when too few did.' },
    balance_matters: text,
    line: maybeObject,
    room_to_fall: maybeNumber,
    ran_out_before: number,
    map_covers: maybeObject,
    summary: text,
    notes: text,
  }),
  list_charts: result({ view: text, charts: list(record({ id: text, title: text, takeaway: maybeText, caption: maybeText, has_table: flag })), next: text }),
  get_chart_data: result({ chart: text, title: text, takeaway: maybeText, caption: maybeText, table: text, columns: list(record({ key: text, label: text })), rows: list(list()), total_rows: number, offset: number, returned: number, next_offset: number }),
  list_scenarios: result({ scenarios: list(scenario) }),
  set_scenario_enabled: result({ scenario, next: text }),
  remove_scenario: result({ removed: object, scenarios: list() }),
  undo_agent_edit: result({ undone: text, next: text }),
};
