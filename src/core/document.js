import { Emitter } from "./emitter.js";

export class VysualDocument {
  #value;
  #lines;
  #lineStarts;
  #version = 1;
  #changeEmitter = new Emitter();

  constructor(value = "") {
    this.#value = normalizeLineEndings(value);
    this.#rebuildLineCache();
  }

  get value() {
    return this.#value;
  }

  get version() {
    return this.#version;
  }

  get lines() {
    return this.#lines;
  }

  get lineCount() {
    return this.#lines.length;
  }

  lineAt(index) {
    return this.#lines[index] ?? "";
  }

  linesInRange(start, end) {
    return this.#lines.slice(start, end);
  }

  positionAt(offset) {
    const safeOffset = Math.max(0, Math.min(offset, this.#value.length));
    let low = 0;
    let high = this.#lineStarts.length - 1;

    while (low <= high) {
      const mid = (low + high) >> 1;
      if (this.#lineStarts[mid] <= safeOffset) {
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    const lineIndex = Math.max(0, high);
    return {
      lineNumber: lineIndex + 1,
      column: safeOffset - this.#lineStarts[lineIndex] + 1,
      offset: safeOffset
    };
  }

  setValue(value, source = "api") {
    const nextValue = normalizeLineEndings(value);
    if (nextValue === this.#value) return;

    const previousValue = this.#value;
    this.#value = nextValue;
    this.#rebuildLineCache();
    this.#version += 1;
    this.#changeEmitter.emit({
      value: this.#value,
      previousValue,
      version: this.#version,
      source
    });
  }

  onDidChange(listener) {
    return this.#changeEmitter.event(listener);
  }

  dispose() {
    this.#changeEmitter.dispose();
  }

  #rebuildLineCache() {
    this.#lines = this.#value.split("\n");
    this.#lineStarts = new Array(this.#lines.length);

    let offset = 0;
    for (let index = 0; index < this.#lines.length; index += 1) {
      this.#lineStarts[index] = offset;
      offset += this.#lines[index].length + 1;
    }
  }
}

export function normalizeLineEndings(value) {
  return String(value ?? "").replace(/\r\n?/g, "\n");
}
