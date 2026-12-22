/**
 * Undo history: labelled snapshots of the state before each change.
 * Pure and serialisable, so the stack survives a reload on this device.
 */

export interface HistoryEntry<T> {
  label: string;
  state: T;
  at: number;
}

export class History<T> {
  private undoStack: HistoryEntry<T>[] = [];
  private redoStack: HistoryEntry<T>[] = [];

  constructor(private cap = 50) {}

  /** Record the state before a change. Same-label bursts coalesce into one step. */
  push(label: string, before: T, now = Date.now()): void {
    const top = this.undoStack[this.undoStack.length - 1];
    if (!(top && top.label === label && now - top.at < 1500)) {
      this.undoStack.push({ label, state: before, at: now });
      if (this.undoStack.length > this.cap) this.undoStack.shift();
    }
    this.redoStack = [];
  }

  get canUndo(): boolean { return this.undoStack.length > 0; }
  get canRedo(): boolean { return this.redoStack.length > 0; }
  get undoLabel(): string | null { return this.undoStack[this.undoStack.length - 1]?.label ?? null; }
  get redoLabel(): string | null { return this.redoStack[this.redoStack.length - 1]?.label ?? null; }

  /** Step back. `current` is kept so redo can return to it exactly. */
  undo(current: T): HistoryEntry<T> | null {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    this.redoStack.push({ label: entry.label, state: current, at: entry.at });
    return entry;
  }

  redo(current: T): HistoryEntry<T> | null {
    const entry = this.redoStack.pop();
    if (!entry) return null;
    this.undoStack.push({ label: entry.label, state: current, at: entry.at });
    return entry;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  toJSON(): { undo: HistoryEntry<T>[]; redo: HistoryEntry<T>[] } {
    return { undo: this.undoStack, redo: this.redoStack };
  }

  static fromJSON<T>(raw: unknown, cap = 50): History<T> {
    const h = new History<T>(cap);
    const ok = (e: unknown): e is HistoryEntry<T> =>
      !!e && typeof e === 'object' && typeof (e as HistoryEntry<T>).label === 'string' && 'state' in (e as object);
    if (raw && typeof raw === 'object') {
      const r = raw as { undo?: unknown; redo?: unknown };
      if (Array.isArray(r.undo)) h.undoStack = r.undo.filter(ok).slice(-cap);
      if (Array.isArray(r.redo)) h.redoStack = r.redo.filter(ok).slice(-cap);
    }
    return h;
  }
}
