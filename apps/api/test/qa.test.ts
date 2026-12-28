import assert from 'node:assert/strict';
import test from 'node:test';
import { runAllMockTests } from '../../../src/engine/testRunner.ts';
import { VERIFICATION_MATRIX } from '../../../src/data/verificationMatrix.ts';

const results = runAllMockTests();
const byId = new Map(results.map((result) => [result.id, result]));

assert.equal(VERIFICATION_MATRIX.length, 20, 'QA-01 through QA-20 must all be defined');

for (const matrixCase of VERIFICATION_MATRIX) {
  test(`${matrixCase.id}: ${matrixCase.title}`, () => {
    const result = byId.get(matrixCase.automatedId);
    assert.ok(result, `Missing automated coverage for ${matrixCase.automatedId}`);
    assert.equal(result.passed, true, result.detail);
  });
}
