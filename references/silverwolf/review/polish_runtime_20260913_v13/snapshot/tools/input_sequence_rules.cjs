/* Test-fixture validation only. This is not a runtime input/replay module. */
const keys = ['up','down','left','right','arrowUp','arrowDown','arrowLeft','arrowRight','space',
  'one','two','three','q','x','r','shift','f','e','g','h','j','k','l','c','v','b','n','m','z','t','y'];
const directions = ['right','up_right','up','up_left','left','down_left','down','down_right'];
const numberFields = ['shots','hp','combo','speed'];
const stringFields = ['action','stance','weapon','direction'];
function validate(input) {
  if (!Array.isArray(input) || !input.length || input.length > 50) throw new Error('Need 1–50 scenarios');
  const ids = new Set();
  for (const scenario of input) {
    if (!scenario || !/^[a-z][a-z0-9_]+$/.test(scenario.id) || ids.has(scenario.id)) throw new Error('Invalid or duplicate scenario id');
    ids.add(scenario.id);
    if (!Array.isArray(scenario.steps) || !scenario.steps.length || scenario.steps.length > 200) throw new Error('Need 1–200 steps');
    let elapsed = 0;
    for (const step of scenario.steps) {
      if (!step || typeof step.label !== 'string' || !step.label.trim()) throw new Error('Step needs a label');
      if (!Number.isFinite(step.dt) || step.dt < 0 || (elapsed += step.dt) > 30000) throw new Error('Invalid or excessive simulation time');
      for (const field of Object.keys(step)) if (!['label','dt','down','up','mouse','aim','expect'].includes(field)) throw new Error('Unknown step field');
      for (const field of ['down','up']) {
        if (step[field] === undefined) continue;
        if (!Array.isArray(step[field]) || new Set(step[field]).size !== step[field].length || step[field].some(key => !keys.includes(key))) throw new Error('Invalid key list');
      }
      if ((step.down || []).some(key => (step.up || []).includes(key))) throw new Error('Conflicting key edges');
      if (Object.hasOwn(step,'mouse') && typeof step.mouse !== 'boolean') throw new Error('Mouse must be boolean');
      if (Object.hasOwn(step,'aim') && !directions.includes(step.aim)) throw new Error('Unknown aim direction');
      if (!step.expect || typeof step.expect !== 'object' || Array.isArray(step.expect) || !Object.keys(step.expect).length) throw new Error('Step needs expectations');
      for (const [field,value] of Object.entries(step.expect)) {
        if (numberFields.includes(field)) { if (!Number.isFinite(value) || value < 0) throw new Error('Invalid numeric expectation'); }
        else if (stringFields.includes(field)) { if (typeof value !== 'string' || !value) throw new Error('Invalid string expectation'); }
        else if (field === 'dead') { if (typeof value !== 'boolean') throw new Error('Invalid dead expectation'); }
        else if (field === 'lock') { if (value !== null && typeof value !== 'string') throw new Error('Invalid lock expectation'); }
        else if (field === 'events') {
          if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid event expectation');
          for (const [event,count] of Object.entries(value)) if (!/^[a-z0-9_]+\/(enter|cancel|complete|fire|hit|revive)$/.test(event) || !Number.isInteger(count) || count < 0) throw new Error('Invalid event count');
        } else throw new Error('Unknown expectation field');
      }
    }
  }
  return structuredClone(input);
}
function compare(actual, expected, events) {
  const mismatches = [];
  for (const [field,value] of Object.entries(expected)) {
    if (field === 'events') {
      for (const [name,count] of Object.entries(value)) {
        const [actionId,type] = name.split('/');
        const found = events.filter(event => event.actionId === actionId && event.type === type).length;
        if (found !== count) mismatches.push({field:name,expected:count,actual:found});
      }
    } else if (typeof value === 'number' ? !Number.isFinite(actual[field]) || Math.abs(actual[field]-value) > 1e-6 : actual[field] !== value) {
      mismatches.push({field,expected:value,actual:actual[field]});
    }
  }
  return mismatches;
}
module.exports = {keys,directions,validate,compare};
