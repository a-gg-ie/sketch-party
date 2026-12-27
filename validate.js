const HEX = /^#[0-9a-fA-F]{6}$/;

// Out-of-range values are clamped, because a pointer dragged outside
// the canvas legitimately reports x < 0 or x > 1. Non-numbers are rejected.
function toUnit(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  return Math.min(1, Math.max(0, n));
}

function toPoint(p) {
  if (!p || typeof p !== "object") return null;
  const x = toUnit(p.x);
  const y = toUnit(p.y);
  return x === null || y === null ? null : { x, y };
}

// Returns a cleaned segment, or null if the input is not acceptable.
function validateSegment(seg) {
  if (!seg || typeof seg !== "object") return null;
  const from = toPoint(seg.from);
  const to = toPoint(seg.to);
  if (!from || !to) return null;
  if (typeof seg.color !== "string" || !HEX.test(seg.color)) return null;
  if (typeof seg.size !== "number" || !Number.isFinite(seg.size)) return null;
  if (!Number.isInteger(seg.sid) || seg.sid < 0 || seg.sid > 1e9) return null;
  return {
    from,
    to,
    color: seg.color.toLowerCase(),
    size: Math.min(30, Math.max(1, Math.round(seg.size))),
    sid: seg.sid, // stroke id: groups segments so undo can remove a whole stroke
  };
}

module.exports = { validateSegment };