import test from "node:test";
import assert from "node:assert/strict";
import { listBrainDefinitions, listSpecialistRoles, planBrainAssignments } from "./brain-system.js";

test("all specialist brains have explicit role catalogs", () => {
 const definitions=listBrainDefinitions();
 assert.equal(definitions.length,9);
 for(const definition of definitions) assert.ok(definition.roles.length>0,definition.id);
 assert.ok(listSpecialistRoles().length>=40);
});
test("research and code tasks route to matching specialist brains", () => {
 const plan=planBrainAssignments("Research documentation and GitHub SDK API, then implement backend API and run tests.");
 const brains=new Set(plan.map(item=>item.brain));
 assert.ok(brains.has("research"));
 assert.ok(brains.has("code"));
 assert.ok(brains.has("analyst"));
 assert.ok(brains.has("security"));
});
test("creative tasks route to design and creative production roles", () => {
 const plan=planBrainAssignments("Create brand identity, UX design, visual assets and video animation.");
 const creative=plan.find(item=>item.brain==="creative");
 assert.ok(creative);
 assert.ok(creative.roles.includes("creative-director"));
 assert.ok(creative.roles.includes("brand-designer"));
});
test("routing is plan-only and labels universal quality gates", () => {
 const plan=planBrainAssignments("Scrivi un copy per una campagna");
 assert.ok(plan.some(item=>item.brain==="analyst"&&item.matchedKeywords.includes("quality-gate")));
 assert.ok(plan.some(item=>item.brain==="security"&&item.matchedKeywords.includes("quality-gate")));
});
