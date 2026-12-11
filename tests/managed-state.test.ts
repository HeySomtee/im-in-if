import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { assertRestoredStore } from "../scripts/managed-state.ts";
test("managed node restore rejects missing, empty and incomplete stores before old keys can start", t=>{
 const root=mkdtempSync(join(tmpdir(),"if-restored-node-"));t.after(()=>{assert(resolve(root).startsWith(resolve(tmpdir())+sep));rmSync(root,{recursive:true});});
 const store=join(root,"fiber","store");mkdirSync(store,{recursive:true});
 assert.throws(()=>assertRestoredStore(root));
 writeFileSync(join(store,"CURRENT"),"");assert.throws(()=>assertRestoredStore(root));
 writeFileSync(join(store,"CURRENT"),"../../different-state");assert.throws(()=>assertRestoredStore(root));
 writeFileSync(join(store,"CURRENT"),"MANIFEST-000001\n");assert.throws(()=>assertRestoredStore(root));
 writeFileSync(join(store,"MANIFEST-000001"),"");assert.throws(()=>assertRestoredStore(root));
 writeFileSync(join(store,"MANIFEST-000001"),"fixture marker, not a real RocksDB store");assert.doesNotThrow(()=>assertRestoredStore(root));
});
