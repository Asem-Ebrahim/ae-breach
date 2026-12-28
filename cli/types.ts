export type Kind = 'login' | 'role' | 'owner' | 'input' | 'limit';

/** Text that is put into a source file. Positions refer to the original file. */
export interface Insert { at: number; text: string; closes: boolean }

/** One place in the code that turns a request away. */
export interface Guard {
  id: number;
  kind: Kind;
  name: string;
  code: string;
  file: string;
  line: number;
  routes: string[];
  inserts: Insert[];
}

export interface Route { id: string; method: string; path: string; file: string; line: number; guards: number[] }

/** Something the tool saw but cannot judge. */
export interface Blind { what: 'middleware' | 'sql' | 'path'; name: string; file: string; line: number; routes: string[] }

export interface Plan { routes: Route[]; guards: Guard[]; blind: Blind[] }

export interface Exchange { as: string | null; method: string; path: string; body?: unknown; times?: number; status: number; reply: string }

export type Reason = 'crash' | 'refused' | 'same' | 'noRequest' | 'notRefused' | 'noStart';

export interface Attack {
  /** open: the attacker got through. held: something else stopped them. untried: no fitting request was found. */
  result: 'open' | 'held' | 'untried';
  reason?: Reason;
  /** The same request with the guard in place and without it. */
  before?: Exchange;
  after?: Exchange;
  victim?: string;
  /** What must not appear in the reply, for lists that are filtered. */
  leak?: string;
}

export interface Check {
  /** rang: a test failed. silent: all tests passed. unseen: no test reaches the guard. */
  result: 'rang' | 'silent' | 'unseen';
  failed: string[];
}

export interface NewTest { name: string; code: string; proven: boolean }

export interface Finding extends Omit<Guard, 'inserts'> { check?: Check; attack?: Attack; test?: NewTest }

/** A route that hands out somebody else's things in the unchanged app. */
export interface Hole { route: string; file: string; line: number; attack: Attack }

export interface Report {
  version: 1;
  project: string;
  date: string;
  done: boolean;
  seconds: number;
  /** The tests that the project brings along. */
  tests: { command: string; passed: boolean; names: string[] };
  routes: Route[];
  guards: Finding[];
  holes: Hole[];
  blind: Blind[];
  /** The test file with everything that was missing. */
  file?: { path: string; text: string };
}
