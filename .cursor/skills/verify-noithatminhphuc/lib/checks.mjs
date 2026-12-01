// Check recording. A check is one observable claim about the app.
//   severity "bug"          -> a failure fails the feature
//   severity "precondition" -> a failure fails the feature (journey could not run as mapped)
//   severity "observation"  -> recorded, never fails the feature
export class Checks {
  constructor(feature) {
    this.feature = feature;
    this.list = [];
  }

  add({ id, title, pass, expected, actual, evidence = [], severity = 'bug', repro }) {
    const entry = { id, title, pass: Boolean(pass), severity, expected, actual, evidence, ...(repro ? { repro } : {}) };
    this.list.push(entry);
    const tag = entry.pass ? 'PASS' : severity === 'observation' ? 'NOTE' : 'FAIL';
    console.log(`  [${tag}] ${this.feature}/${id} - ${title}${entry.pass ? '' : ` | expected: ${fmt(expected)} | actual: ${fmt(actual)}`}`);
    return entry.pass;
  }

  get failed() {
    return this.list.filter((c) => !c.pass && c.severity !== 'observation');
  }

  summary() {
    return {
      feature: this.feature,
      pass: this.failed.length === 0,
      total: this.list.length,
      passed: this.list.filter((c) => c.pass).length,
      failed: this.failed.length,
      observations: this.list.filter((c) => !c.pass && c.severity === 'observation').length,
    };
  }
}

function fmt(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s && s.length > 300 ? `${s.slice(0, 300)}…` : s;
}
