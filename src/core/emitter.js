export class Emitter {
  #listeners = new Set();

  event(listener) {
    this.#listeners.add(listener);
    return {
      dispose: () => this.#listeners.delete(listener)
    };
  }

  emit(payload) {
    for (const listener of [...this.#listeners]) {
      listener(payload);
    }
  }

  dispose() {
    this.#listeners.clear();
  }
}
