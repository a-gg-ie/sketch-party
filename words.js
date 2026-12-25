const WORDS = [
  "apple", "banana", "bicycle", "castle", "cat", "chair", "cloud", "computer",
  "dragon", "elephant", "fire", "flower", "ghost", "guitar", "hammer", "house",
  "ice cream", "island", "key", "ladder", "lion", "moon", "mountain", "pizza",
  "rainbow", "robot", "rocket", "sandwich", "snowman", "spider", "sun",
  "train", "tree", "umbrella", "volcano", "whale", "windmill", "bridge",
  "camera", "clock",
];

function pickWord(random = Math.random) {
  return WORDS[Math.floor(random() * WORDS.length)];
}

module.exports = { WORDS, pickWord };