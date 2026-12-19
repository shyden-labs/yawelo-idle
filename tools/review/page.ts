/** A page the review tool answers with. */
export interface Reply {
  readonly status: number;
  readonly type: string;
  readonly body: string;
}

/** The course files the tool may open: their names, and a read by name. */
export interface Courses {
  readonly names: readonly string[];
  readonly read: (name: string) => string;
}

export function respond(_url: string, _courses: Courses): Reply {
  throw new Error('respond is not built');
}
