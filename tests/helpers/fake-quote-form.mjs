// A small stand-in for the browser objects initConversionTracking() (conversion-tracking-client.ts)
// touches, so the quote form's submit flow can be driven in node:test without a browser: a document
// with one quote form, a fetch whose answers the test releases by hand, and a record of every
// classic (non-fetch) post. It models only what the flow reads: text fields, a hidden field
// (whose value survives reset(), as an <input type="hidden"> does), the submit button, the
// confirmation line and `inert`.

class HTMLElementStub {}
class HTMLFormElementStub extends HTMLElementStub {}
class HTMLDialogElementStub extends HTMLElementStub {}

/** Every property the quote form flow sets or reads on a control. */
function control(name, type, value) {
  return { name, type, value, defaultValue: value };
}

/**
 * Installs the browser globals the client reads and returns the harness; call `restore()` after.
 * `fields`: [name, type, initial value] of the form's controls, in document order.
 */
export function installQuoteFormHarness({ action = 'https://formspree.io/f/abc123', fields }) {
  const saved = new Map();
  const set = (key, value) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };

  const posts = [];
  const events = [];
  const requests = [];
  const listeners = new Map();

  const controls = fields.map(([name, type, value]) => control(name, type, value));
  const sent = { hidden: true };
  const button = { disabled: false };
  const documentStub = {
    createElement(tag) {
      const element = { tag, children: [], method: '', action: '', submit() { posts.push({ via: 'temporary form', action: element.action, entries: element.children.map((c) => [c.name, c.value]) }); } };
      element.append = (child) => element.children.push(child);
      element.setAttribute = (key, value) => { element[key] = value; };
      return element;
    },
    body: { append() {} },
    getElementById: (id) => (id === 'quote-form' ? form : null),
    addEventListener() {},
  };

  const form = Object.assign(new HTMLFormElementStub(), {
    inert: false,
    ownerDocument: documentStub,
    getAttribute: (name) => (name === 'action' ? action : null),
    querySelector(selector) {
      if (selector === '[data-lead-sent]') return sent;
      if (selector === 'button[type="submit"]') return button;
      return null;
    },
    querySelectorAll(selector) {
      const type = /^input\[type="(\w+)"\]$/.exec(selector)?.[1];
      return type ? controls.filter((c) => c.type === type) : [];
    },
    addEventListener(type, listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    /** A hidden control keeps its value: its `value` property is its default. Others go back to the default. */
    reset() {
      for (const c of controls) if (c.type !== 'hidden') c.value = c.defaultValue;
    },
    /** The classic post of the live form. */
    submit() {
      posts.push({ via: 'form', action, entries: controls.map((c) => [c.name, c.value]) });
    },
  });

  set('HTMLFormElement', HTMLFormElementStub);
  set('HTMLDialogElement', HTMLDialogElementStub);
  set('Element', HTMLElementStub);
  set('FormData', class {
    constructor() {
      this.entries = controls.map((c) => [c.name, c.value]);
    }
    [Symbol.iterator]() {
      return this.entries[Symbol.iterator]();
    }
  });
  set('gtag', (...args) => events.push(args));
  set('fetch', (url, init) => {
    return new Promise((resolve, reject) => {
      // Like fetch: an aborted signal rejects the request with an AbortError.
      init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      requests.push({
        url,
        signal: init.signal,
        body: new URLSearchParams(init.body),
        answer: (status, json) => resolve({ status, json: async () => json }),
        fail: () => reject(new TypeError('network')),
      });
    });
  });

  return {
    form,
    controls,
    button,
    sent,
    posts,
    events,
    requests,
    /** Sets a control the way typing, or the product opener, does. */
    type(name, value) {
      controls.find((c) => c.name === name).value = value;
    },
    value: (name) => controls.find((c) => c.name === name).value,
    /** Fires the form's submit listeners; resolves when the flow is done. */
    submit() {
      const event = { preventDefault() {} };
      return Promise.all((listeners.get('submit') ?? []).map((listener) => listener(event)));
    },
    restore() {
      for (const [key, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
    },
  };
}
