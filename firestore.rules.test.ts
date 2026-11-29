import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const rulesText = readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
const blueprint = JSON.parse(readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf8'));

test('firestore.rules includes default deny catch-all and rules_version = 2', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules covers every collection defined in firebase-blueprint.json', () => {
  const paths = Object.keys(blueprint.firestore);
  for (const colPath of paths) {
    const topCollection = colPath.split('/').filter(Boolean)[0];
    assert.ok(
      rulesText.includes(`match /${topCollection}/`),
      `Missing match block for collection /${topCollection}`
    );
  }
});

test('Dirty Dozen security gates are present in firestore.rules', () => {
  // Pillar 2 & 3: ID hardening & validation helpers
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /function isValidUserPublic\(/);
  assert.match(rulesText, /function isValidUserPrivate\(/);
  assert.match(rulesText, /function isValidGuestPass\(/);
  assert.match(rulesText, /function isValidComplaint\(/);
  assert.match(rulesText, /function isValidNotice\(/);

  // Pillar 4 & 5: Email verification & no blanket reads
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.ok(!/allow read:\s*if isSignedIn\(\);/.test(rulesText), 'Must not allow blanket reads');

  // Pillar 6: PII isolation & strict affectedKeys
  assert.match(rulesText, /match \/private\/\{docId\}/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);

  // Pillar 8: Temporal integrity (request.time)
  assert.match(rulesText, /request\.time/);
});
