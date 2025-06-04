const canvas = document.getElementById("gridCanvas");
const ctx = canvas.getContext("2d");

const playBtn = document.getElementById("playBtn");
const stepBtn = document.getElementById("stepBtn");
const randomBtn = document.getElementById("randomBtn");
const clearBtn = document.getElementById("clearBtn");

const brushRange = document.getElementById("brushRange");
const decayRange = document.getElementById("decayRange");
const couplingRange = document.getElementById("couplingRange");
const speedRange = document.getElementById("speedRange");

const brushValueEl = document.getElementById("brushValue");
const decayValueEl = document.getElementById("decayValue");
const couplingValueEl = document.getElementById("couplingValue");
const speedValueEl = document.getElementById("speedValue");

const activeCellsEl = document.getElementById("activeCells");
const avgEnergyEl = document.getElementById("avgEnergy");
const entropyEl = document.getElementById("entropy");
const generationEl = document.getElementById("generation");

const COLS = 42;
const ROWS = 26;
const CELL_W = canvas.width / COLS;
const CELL_H = canvas.height / ROWS;

const state = {
  field: new Float32Array(COLS * ROWS),
  next: new Float32Array(COLS * ROWS),
  brushRadius: Number(brushRange.value),
  decay: Number(decayRange.value),
  coupling: Number(couplingRange.value),
  fps: Number(speedRange.value),
  generation: 0,
  running: false,
  painting: false,
  lastTick: 0
};

function idx(x, y) {
  return y * COLS + x;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothActivation(v) {
  return 1 / (1 + Math.exp(-10 * (v - 0.48)));
}

function randomizeField() {
  for (let i = 0; i < state.field.length; i += 1) {
    const spark = Math.random() > 0.86 ? Math.random() : Math.random() * 0.2;
    state.field[i] = spark;
  }
  state.generation = 0;
}

function clearField() {
  state.field.fill(0);
  state.next.fill(0);
  state.generation = 0;
}

function stepSimulation() {
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const centerIndex = idx(x, y);
      const current = state.field[centerIndex];

      let neighborSum = 0;
      let neighbors = 0;

      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) {
            continue;
          }
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) {
            continue;
          }
          neighborSum += state.field[idx(nx, ny)];
          neighbors += 1;
        }
      }

      const neighborAvg = neighbors ? neighborSum / neighbors : 0;
      const activation = smoothActivation(neighborAvg);
      const persistence = current * (1 - state.decay);
      const resonance = activation * state.coupling * 0.75;
      const nonlinear = current > 0.72 ? 0.08 : 0;
      const noise = (Math.random() - 0.5) * 0.03;

      state.next[centerIndex] = clamp01(persistence + resonance + nonlinear + noise);
    }
  }

  const swap = state.field;
  state.field = state.next;
  state.next = swap;
  state.generation += 1;
}

function valueToColor(value) {
  const cold = [8, 16, 26];
  const mid = [46, 196, 182];
  const warm = [255, 159, 28];

  let r;
  let g;
  let b;

  if (value < 0.55) {
    const t = value / 0.55;
    r = cold[0] + (mid[0] - cold[0]) * t;
    g = cold[1] + (mid[1] - cold[1]) * t;
    b = cold[2] + (mid[2] - cold[2]) * t;
  } else {
    const t = (value - 0.55) / 0.45;
    r = mid[0] + (warm[0] - mid[0]) * t;
    g = mid[1] + (warm[1] - mid[1]) * t;
    b = mid[2] + (warm[2] - mid[2]) * t;
  }

  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const value = state.field[idx(x, y)];
      ctx.fillStyle = valueToColor(value);
      ctx.fillRect(x * CELL_W, y * CELL_H, CELL_W + 0.8, CELL_H + 0.8);
    }
  }

  ctx.strokeStyle = "rgba(110, 134, 148, 0.12)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x += 1) {
    const xPos = x * CELL_W;
    ctx.beginPath();
    ctx.moveTo(xPos, 0);
    ctx.lineTo(xPos, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y += 1) {
    const yPos = y * CELL_H;
    ctx.beginPath();
    ctx.moveTo(0, yPos);
    ctx.lineTo(canvas.width, yPos);
    ctx.stroke();
  }
}

function updateStats() {
  let active = 0;
  let sum = 0;
  const buckets = new Array(10).fill(0);

  for (let i = 0; i < state.field.length; i += 1) {
    const v = state.field[i];
    sum += v;
    if (v > 0.52) {
      active += 1;
    }
    const bucket = Math.min(9, Math.floor(v * 10));
    buckets[bucket] += 1;
  }

  const total = state.field.length;
  const mean = sum / total;
  let entropy = 0;
  for (const count of buckets) {
    if (!count) {
      continue;
    }
    const p = count / total;
    entropy -= p * Math.log2(p);
  }

  activeCellsEl.textContent = String(active);
  avgEnergyEl.textContent = mean.toFixed(2);
  entropyEl.textContent = entropy.toFixed(2);
  generationEl.textContent = String(state.generation);
}

function paintAt(event) {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
  const y = ((event.clientY - rect.top) / rect.height) * canvas.height;

  const gx = Math.floor(x / CELL_W);
  const gy = Math.floor(y / CELL_H);

  for (let dy = -state.brushRadius; dy <= state.brushRadius; dy += 1) {
    for (let dx = -state.brushRadius; dx <= state.brushRadius; dx += 1) {
      const px = gx + dx;
      const py = gy + dy;
      if (px < 0 || py < 0 || px >= COLS || py >= ROWS) {
        continue;
      }
      const d = Math.hypot(dx, dy);
      if (d > state.brushRadius + 0.35) {
        continue;
      }
      const intensity = 1 - d / (state.brushRadius + 1);
      const id = idx(px, py);
      state.field[id] = clamp01(state.field[id] + intensity * 0.45);
    }
  }

  render();
  updateStats();
}

canvas.addEventListener("pointerdown", (event) => {
  state.painting = true;
  paintAt(event);
});

canvas.addEventListener("pointermove", (event) => {
  if (!state.painting) {
    return;
  }
  paintAt(event);
});

window.addEventListener("pointerup", () => {
  state.painting = false;
});

playBtn.addEventListener("click", () => {
  state.running = !state.running;
  playBtn.textContent = state.running ? "Pause" : "Play";
});

stepBtn.addEventListener("click", () => {
  stepSimulation();
  render();
  updateStats();
});

randomBtn.addEventListener("click", () => {
  randomizeField();
  render();
  updateStats();
});

clearBtn.addEventListener("click", () => {
  clearField();
  render();
  updateStats();
});

brushRange.addEventListener("input", () => {
  state.brushRadius = Number(brushRange.value);
  brushValueEl.textContent = String(state.brushRadius);
});

decayRange.addEventListener("input", () => {
  state.decay = Number(decayRange.value);
  decayValueEl.textContent = state.decay.toFixed(2);
});

couplingRange.addEventListener("input", () => {
  state.coupling = Number(couplingRange.value);
  couplingValueEl.textContent = state.coupling.toFixed(2);
});

speedRange.addEventListener("input", () => {
  state.fps = Number(speedRange.value);
  speedValueEl.textContent = String(state.fps);
});

function animate(timestamp) {
  const frameBudget = 1000 / state.fps;
  if (state.running && timestamp - state.lastTick >= frameBudget) {
    stepSimulation();
    state.lastTick = timestamp;
  }

  render();
  updateStats();
  requestAnimationFrame(animate);
}

randomizeField();
brushValueEl.textContent = brushRange.value;
decayValueEl.textContent = Number(decayRange.value).toFixed(2);
couplingValueEl.textContent = Number(couplingRange.value).toFixed(2);
speedValueEl.textContent = speedRange.value;
requestAnimationFrame(animate);
