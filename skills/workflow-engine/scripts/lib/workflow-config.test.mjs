/**
 * The re-check keys of a workflow's `workflows:` entry: `max_rechecks` and
 * `recheck_scope`. Run with `node --test` (Node >= 20, `node:` builtins only).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { judgeWorkflowConfig } from './workflow-config.mjs';

const verifying = {
  nodes: { verify: { uses: 'skill:implementation-verifier' } },
  inputs: {},
};

const judge = (entry, folded = verifying) =>
  judgeWorkflowConfig({ entry, name: 'development', folded, file: '.maister/config.yml', project: '.' });

test('valid re-check settings are kept', () => {
  assert.deepEqual(judge({ max_rechecks: 0, recheck_scope: 'full' }), {
    config: { max_rechecks: 0, recheck_scope: 'full' },
    warnings: [],
  });
});

test('invalid re-check settings are ignored with one warning each', () => {
  const { config, warnings } = judge({ max_rechecks: 11, recheck_scope: 'all' });
  assert.equal(config, null);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /workflows\.development\.max_rechecks/);
  assert.match(warnings[1], /workflows\.development\.recheck_scope/);
});

test('unset re-check settings give no config, and a workflow with no verification step ignores them', () => {
  assert.deepEqual(judge({}), { config: null, warnings: [] });
  const noVerify = judge({ recheck_scope: 'full' }, { nodes: { plan: { uses: 'skill:specification-creator' } }, inputs: {} });
  assert.equal(noVerify.config, null);
  assert.equal(noVerify.warnings.length, 1);
});
