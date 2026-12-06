const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const gameSource = fs.readFileSync(path.join(__dirname, "..", "game.js"), "utf8");

function createGame() {
  const elements = new Map();
  const windowHandlers = new Map();
  const drawLog = { birdY: [], rivalX: [] };
  const gradient = { addColorStop() {} };

  const context = new Proxy({}, {
    get(target, property) {
      if (property === "createLinearGradient" || property === "createRadialGradient") {
        return () => gradient;
      }
      if (property === "translate") {
        return (x, y) => {
          if (x === 245) drawLog.birdY.push(y);
          else if (Number.isFinite(x) && x >= 50 && x < 245) drawLog.rivalX.push(x);
        };
      }
      if (!(property in target)) target[property] = () => {};
      return target[property];
    },
    set(target, property, value) {
      target[property] = value;
      return true;
    }
  });

  function getElement(id) {
    if (elements.has(id)) return elements.get(id);

    const handlers = new Map();
    const classes = new Set();
    const element = {
      id,
      width: 960,
      height: 540,
      textContent: "",
      style: {},
      attributes: {},
      handlers,
      classes,
      classList: {
        add(name) { classes.add(name); },
        remove(name) { classes.delete(name); },
        contains(name) { return classes.has(name); },
        toggle(name, force) {
          const shouldAdd = force === undefined ? !classes.has(name) : Boolean(force);
          if (shouldAdd) classes.add(name);
          else classes.delete(name);
          return shouldAdd;
        }
      },
      addEventListener(type, callback) { handlers.set(type, callback); },
      setAttribute(name, value) { this.attributes[name] = String(value); },
      getAttribute(name) { return this.attributes[name] ?? null; },
      getContext(type) {
        assert.equal(type, "2d");
        return context;
      },
      dispatch(type, event = {}) {
        const callback = handlers.get(type);
        if (callback) callback(event);
      }
    };
    elements.set(id, element);
    return element;
  }

  const document = { getElementById: getElement };
  const window = {
    addEventListener(type, callback) { windowHandlers.set(type, callback); }
  };

  const savedValues = new Map();
  const localStorage = {
    getItem(key) { return savedValues.has(key) ? savedValues.get(key) : null; },
    setItem(key, value) { savedValues.set(key, String(value)); }
  };

  let requestFrame = null;
  let timestamp = 0;
  const requestAnimationFrame = callback => { requestFrame = callback; };
  const deterministicMath = Object.create(Math);
  deterministicMath.random = () => 0.5;

  vm.runInNewContext(gameSource, {
    document,
    window,
    localStorage,
    requestAnimationFrame,
    Math: deterministicMath
  }, { filename: "game.js" });

  function step(frames = 1) {
    for (let i = 0; i < frames; i += 1) {
      assert.equal(typeof requestFrame, "function", "game should schedule its animation frame");
      timestamp += 33;
      const callback = requestFrame;
      requestFrame = null;
      callback(timestamp);
    }
  }

  function key(code, repeat = false) {
    const callback = windowHandlers.get("keydown");
    assert.equal(typeof callback, "function", "keyboard handler should be registered");
    callback({ code, repeat, preventDefault() {} });
  }

  function click(id) {
    getElement(id).dispatch("click");
  }

  function autoFlap() {
    const y = drawLog.birdY[drawLog.birdY.length - 1];
    if (Number.isFinite(y) && y > 250) key("Space");
  }

  function stepAndAutoFlap(frames = 1) {
    for (let i = 0; i < frames; i += 1) {
      step();
      autoFlap();
    }
  }

  return {
    element: getElement,
    drawLog,
    step,
    key,
    click,
    autoFlap,
    stepAndAutoFlap,
    get timeSeconds() { return timestamp / 1000; }
  };
}

test("1. Start: Start flying hides the start overlay and begins a round", () => {
  const game = createGame();
  assert.equal(game.element("overlay").classList.contains("hidden"), false);

  game.click("start-button");

  assert.equal(game.element("overlay").classList.contains("hidden"), true);
  assert.equal(game.element("score").textContent, "0 / 30");
  assert.equal(game.element("boost-status").textContent, "READY");
});

test("2. Controls: Space and the on-screen flap button make the bird rise", () => {
  const game = createGame();
  game.key("KeyX");
  assert.equal(game.element("overlay").classList.contains("hidden"), false, "an unrelated key should not start the game");

  game.click("start-button");
  game.step(3);

  const beforeSpace = game.drawLog.birdY.at(-1);
  game.key("Space");
  game.step();
  const afterSpace = game.drawLog.birdY.at(-1);
  assert.ok(afterSpace < beforeSpace, "Space should move the bird upward");

  const beforeButton = game.drawLog.birdY.at(-1);
  game.click("flap-button");
  game.step();
  const afterButton = game.drawLog.birdY.at(-1);
  assert.ok(afterButton < beforeButton, "the FLAP button should move the bird upward");

  const beforeInvalidKey = game.drawLog.birdY.at(-1);
  game.key("KeyX");
  game.step();
  assert.ok(Number.isFinite(beforeInvalidKey), "bird position should remain measurable after an unrelated key");
});

test("3. New rule: W shoves the rival backward, then respects its cooldown", () => {
  const game = createGame();
  game.click("start-button");
  game.step(2);

  const rivalBefore = game.drawLog.rivalX.at(-1);
  game.key("KeyW");
  game.step();
  const rivalAfter = game.drawLog.rivalX.at(-1);

  assert.ok(rivalAfter < rivalBefore, "the rival should move backward when W is activated");
  assert.equal(game.element("boost-status").textContent, "BOOSTING!");

  game.key("KeyW", true);
  game.stepAndAutoFlap(86);
  const duringCooldown = game.element("boost-status").textContent;
  assert.match(duringCooldown, /^\d+\.\ds$/, "boost should finish and show a numeric cooldown");

  game.key("KeyW");
  assert.equal(game.element("boost-status").textContent, duringCooldown, "W should not bypass an active cooldown");

  game.stepAndAutoFlap(75);
  assert.equal(game.element("boost-status").textContent, "READY", "boost should become available after the cooldown");
  game.key("KeyW");
  game.step();
  assert.equal(game.element("boost-status").textContent, "BOOSTING!", "W should work again after recharge");
});

test("4. Ending: the player can win at 30 pipes and can lose to the chaser or an obstacle", () => {
  const winningGame = createGame();
  winningGame.click("start-button");

  let nextBoostFrame = 0;
  let winFrames = 0;
  for (; winFrames < 2200; winFrames += 1) {
    if (winFrames >= nextBoostFrame) {
      winningGame.key("KeyW");
      nextBoostFrame = winFrames + 150;
    }
    winningGame.step();
    winningGame.autoFlap();
    if (!winningGame.element("overlay").classList.contains("hidden")) break;
  }

  assert.equal(winningGame.element("score").textContent, "30 / 30");
  assert.equal(winningGame.element("overlay-title").textContent, "Flight complete!");
  assert.equal(winningGame.element("overlay-card").classList.contains("victory"), true);
  assert.equal(winningGame.element("boost-status").textContent, "ESCAPED", "the boost HUD should leave BOOSTING state after a win");

  const chaserLoss = createGame();
  chaserLoss.click("start-button");
  let chaseFrames = 0;
  for (; chaseFrames < 700; chaseFrames += 1) {
    chaserLoss.step();
    chaserLoss.autoFlap();
    if (!chaserLoss.element("overlay").classList.contains("hidden")) break;
  }
  assert.equal(chaserLoss.element("overlay-title").textContent, "Too close!");
  assert.equal(chaserLoss.element("boost-status").textContent, "ROUND OVER", "the boost HUD should leave BOOSTING state after a chase loss");

  const obstacleLoss = createGame();
  obstacleLoss.click("start-button");
  obstacleLoss.step(90);
  assert.equal(obstacleLoss.element("overlay-title").textContent, "Nice try!");
  assert.equal(obstacleLoss.element("boost-status").textContent, "ROUND OVER");
});

test("5. Restart: replay and Enter both reset the round state", () => {
  const replayGame = createGame();
  replayGame.click("start-button");
  replayGame.step(90);
  assert.equal(replayGame.element("overlay").classList.contains("hidden"), false);

  replayGame.click("start-button");
  assert.equal(replayGame.element("overlay").classList.contains("hidden"), true);
  assert.equal(replayGame.element("score").textContent, "0 / 30");
  assert.equal(replayGame.element("boost-status").textContent, "READY");
  assert.equal(replayGame.element("overlay-card").classList.contains("victory"), false);

  replayGame.step(90);
  replayGame.key("Enter");
  assert.equal(replayGame.element("overlay").classList.contains("hidden"), true);
  assert.equal(replayGame.element("score").textContent, "0 / 30");
});
