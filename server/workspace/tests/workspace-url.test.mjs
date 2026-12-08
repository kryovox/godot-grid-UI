import test from 'node:test';
import assert from 'node:assert/strict';
import {workspaceURL} from '../src/workspace-url.mjs';

for (const base of ['/', '/godot/']) {
  test(`workspace URLs stay under ${base}`, () => {
    const entry = 'https://studio.example' + base + '?inside=1';
    for (const path of ['api/desktop','api/desktop-http','palette.json','api/projects/id/download','third-party/NOTICES.txt']) {
      assert.equal(workspaceURL('/'+path,entry).href, 'https://studio.example'+base+path);
    }
    assert.equal(workspaceURL('/api/projects/id/file?path=folder%2Fscene.tscn',entry).search,'?path=folder%2Fscene.tscn');
  });
}
