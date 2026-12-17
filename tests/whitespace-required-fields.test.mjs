// Behaviour of flagWhitespaceOnlyRequired: native required accepts "   "; we flag it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flagWhitespaceOnlyRequired, initConversionTracking } from '../src/lib/analytics/conversion-tracking-client.ts';

class TextControlStub {
  constructor({ required = true, value = '' } = {}) {
    this.required = required;
    this.value = value;
    this.message = undefined;
  }
  setCustomValidity(message) {
    this.message = message;
  }
}

class HTMLInputElementStub extends TextControlStub {}
class HTMLTextAreaElementStub extends TextControlStub {}
class HTMLFormElementStub {}
class HTMLDialogElementStub {}

const STUBS = {
  HTMLInputElement: HTMLInputElementStub,
  HTMLTextAreaElement: HTMLTextAreaElementStub,
  HTMLFormElement: HTMLFormElementStub,
  HTMLDialogElement: HTMLDialogElementStub,
};

function withTextControls(run) {
  const saved = Object.fromEntries(Object.keys(STUBS).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(STUBS)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  try {
    run();
  } finally {
    for (const [key, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

test('whitespace-only required input and textarea are flagged; real text and optional fields are not', () => {
  withTextControls(() => {
    const empty = new HTMLInputElementStub({ required: true, value: '   ' });
    flagWhitespaceOnlyRequired(empty);
    assert.equal(empty.message, 'Vui lòng nhập thông tin, không chỉ khoảng trắng');

    const filled = new HTMLInputElementStub({ required: true, value: ' Lan ' });
    flagWhitespaceOnlyRequired(filled);
    assert.equal(filled.message, '');

    const optional = new HTMLInputElementStub({ required: false, value: '   ' });
    flagWhitespaceOnlyRequired(optional);
    assert.equal(optional.message, undefined);

    const area = new HTMLTextAreaElementStub({ required: true, value: '\t\n' });
    assert.equal(area instanceof HTMLInputElement, false, 'textarea stub must not be an HTMLInputElement (or dropping the textarea branch still passes)');
    flagWhitespaceOnlyRequired(area);
    assert.equal(area.message, 'Vui lòng nhập thông tin, không chỉ khoảng trắng');

    flagWhitespaceOnlyRequired(null);
    flagWhitespaceOnlyRequired({});
  });
});

test('initConversionTracking flags whitespace on input even when no lead form is wired', () => {
  withTextControls(() => {
    const listeners = [];
    initConversionTracking({
      getElementById: () => null,
      addEventListener(type, listener) {
        listeners.push({ type, listener });
      },
    });
    const input = listeners.find((l) => l.type === 'input');
    assert.ok(input, 'input listener is attached independently of leadFetchAllowed');
    const el = new HTMLInputElementStub({ required: true, value: '  ' });
    input.listener({ target: el });
    assert.equal(el.message, 'Vui lòng nhập thông tin, không chỉ khoảng trắng');
  });
});
