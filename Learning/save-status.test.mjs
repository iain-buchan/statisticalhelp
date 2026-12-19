import test from 'node:test';
import assert from 'node:assert/strict';
import {saveStatus,savingText,copyText,failedText} from './save-status.mjs';

const recorder=(openedAt)=>{const shown=[];return {shown,status:saveStatus(text=>shown.push(text),openedAt)};};

test('a new save shows Saving… and is numbered from the time the page opened',()=>{
  const {shown,status}=recorder(1_766_000_000_000);
  assert.equal(status.saving(),1_766_000_000_000_001);
  assert.ok(Number.isSafeInteger(status.revision));
  assert.deepEqual(shown,[savingText]);
});

test('a current success shows where the record was saved',()=>{
  const {shown,status}=recorder(5);
  status.saved(status.saving(),'this PC');
  assert.deepEqual(shown,[savingText,'Saved on this PC']);
});

test('a current failure says whether a separate recovery copy was saved',()=>{
  const {shown,status}=recorder(5);
  status.failed({revision:status.saving(),copy:true});
  status.failed({revision:status.saving(),copy:false});
  status.failed({revision:status.saving()});
  assert.deepEqual(shown,[savingText,copyText,savingText,failedText,savingText,failedText]);
});

test('a late success or a late failure of an earlier save changes nothing',()=>{
  const {shown,status}=recorder(5);
  const first=status.saving(),second=status.saving();
  status.saved(first,'this Mac');
  status.failed({revision:first,copy:false});
  assert.deepEqual(shown,[savingText,savingText]);
  status.saved(second,'this Mac');
  assert.deepEqual(shown,[savingText,savingText,'Saved on this Mac']);
});

test('the next save after a failure succeeds and says so',()=>{
  const {shown,status}=recorder(5);
  status.failed({revision:status.saving(),copy:true});
  status.saved(status.saving(),'this PC');
  assert.deepEqual(shown,[savingText,copyText,savingText,'Saved on this PC']);
});

test('a completion from a previous page never matches a save of the next page',()=>{
  const earlier=recorder(1_766_000_000_000),later=recorder(1_766_000_000_001);
  let last;for(let i=0;i<999;i++)last=earlier.status.saving();
  later.status.saving();
  later.status.saved(last,'this PC');
  later.status.failed({revision:last,copy:true});
  assert.ok(last<later.status.revision);
  assert.deepEqual(later.shown,[savingText]);
});

test('completions that name no current save are ignored',()=>{
  const {shown,status}=recorder(5);
  const revision=status.saving();
  status.saved(String(revision),'this PC');
  status.failed(null);status.failed(undefined);status.failed({copy:true});status.failed({revision:String(revision),copy:true});
  assert.deepEqual(shown,[savingText]);
});
