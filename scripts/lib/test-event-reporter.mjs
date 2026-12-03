// node:test reporter: one JSON line per finished test, with the file it came from. The default
// reporters cannot tell which file a test belongs to (TAP has no file field) and list a file with
// zero tests as one passing test named after the file; scripts/test-nonempty.mjs judges each file
// from these lines instead. Usage: node --test --test-reporter=<this file> --test-reporter-destination=<out.jsonl>
export default async function* testEventReporter(source) {
  for await (const event of source) {
    if (event.type !== 'test:pass' && event.type !== 'test:fail') continue;
    const d = event.data;
    const error = d.details?.error;
    const text = String(error?.cause?.message ?? error?.message ?? '');
    yield `${JSON.stringify({
      type: event.type,
      file: d.file,
      name: d.name,
      nesting: d.nesting,
      kind: d.details?.type, // 'test' or 'suite'
      skip: d.skip !== undefined,
      todo: d.todo !== undefined,
      failureType: error?.failureType,
      code: error?.cause?.code ?? error?.code,
      message: text.split('\n')[0],
      // fast-check prints the shrunk input on a line of its own; scripts/prove-property-on-commit.mjs shows it.
      counterexample: text.split('\n').find((l) => l.trim().startsWith('Counterexample:'))?.trim(),
    })}\n`;
  }
}
