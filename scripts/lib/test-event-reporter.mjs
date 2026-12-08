// node:test reporter: one JSON line per finished test or suite, with the file it came from. The
// default reporters cannot tell which file a test belongs to (TAP has no file field) and list a file
// with zero tests as one passing test named after the file; scripts/lib/test-run-classifier.mjs
// judges each event from these lines instead.
// Usage: node --test --test-reporter=<this file> --test-reporter-destination=<out.jsonl>
//
// `errors` is the error's cause chain, outermost first: node:test's ERR_TEST_FAILURE wrapper, then
// what the test threw, then that error's causes (fast-check puts the predicate's own error there).
// Only the first line of each message is kept.
const MAX_CHAIN = 8;

function chainOf(error) {
  const chain = [];
  for (let e = error; e && chain.length < MAX_CHAIN; e = e.cause) {
    chain.push({ name: e.name, code: e.code, message: String(e.message ?? '') });
  }
  return chain;
}

export default async function* testEventReporter(source) {
  for await (const event of source) {
    if (event.type !== 'test:pass' && event.type !== 'test:fail') continue;
    const d = event.data;
    const error = d.details?.error;
    const chain = chainOf(error);
    const lines = chain.flatMap((e) => e.message.split('\n'));
    yield `${JSON.stringify({
      type: event.type,
      file: d.file,
      name: d.name,
      nesting: d.nesting,
      kind: d.details?.type, // 'test' or 'suite'
      skip: d.skip !== undefined,
      todo: d.todo !== undefined,
      failureType: error?.failureType,
      errors: chain.map((e) => ({ name: e.name, code: e.code, message: e.message.split('\n')[0] })),
      // fast-check prints the shrunk input and the seed on lines of their own; scripts/prove-property-on-commit.mjs shows them.
      counterexample: lines.find((l) => l.trim().startsWith('Counterexample:'))?.trim(),
      seed: lines.map((l) => /^\{ seed: (-?\d+)/.exec(l.trim())?.[1]).find(Boolean),
    })}\n`;
  }
}
