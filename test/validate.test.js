const test = require("node:test");
const assert = require("node:assert");
const { validateSegment } = require("../validate");

const good = () => ({
  from: { x: 0.1, y: 0.2 },
  to: { x: 0.3, y: 0.4 },
  color: "#FF0000",
  size: 5,
  sid: 1,
});

test("accepts a valid segment and lowercases the color", () => {
  const out = validateSegment(good());
  assert.equal(out.color, "#ff0000");
  assert.equal(out.size, 5);
});

test("rejects non-objects", () => {
  assert.equal(validateSegment(null), null);
  assert.equal(validateSegment("hello"), null);
  assert.equal(validateSegment(42), null);
});

test("rejects bad colors", () => {
  for (const color of ["red", "#fff", "javascript:alert(1)", "#gggggg", 123]) {
    assert.equal(validateSegment({ ...good(), color }), null);
  }
});

test("rejects non-numeric or non-finite coordinates", () => {
  assert.equal(validateSegment({ ...good(), from: { x: "0.5", y: 0.5 } }), null);
  assert.equal(validateSegment({ ...good(), to: { x: NaN, y: 0.5 } }), null);
  assert.equal(validateSegment({ ...good(), to: { x: Infinity, y: 0.5 } }), null);
  assert.equal(validateSegment({ ...good(), from: null }), null);
});

test("clamps out-of-range coordinates and size", () => {
  const out = validateSegment({ ...good(), from: { x: -2, y: 9 }, size: 999 });
  assert.deepEqual(out.from, { x: 0, y: 1 });
  assert.equal(out.size, 30);
  assert.equal(validateSegment({ ...good(), size: -5 }).size, 1);
});

test("rejects a bad stroke id", () => {
  assert.equal(validateSegment({ ...good(), sid: "1" }), null);
  assert.equal(validateSegment({ ...good(), sid: -1 }), null);
  assert.equal(validateSegment({ ...good(), sid: 1.5 }), null);
});

test("drops unexpected extra properties", () => {
  const out = validateSegment({ ...good(), evil: "<script>" });
  assert.equal(out.evil, undefined);
});