(() => {
  'use strict';

  const canvas = document.querySelector('#rift-canvas');
  const view = canvas?.getContext('2d', { alpha: false });
  if (!view) return;
  canvas.style.imageRendering = 'pixelated';

  const settings = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const content = document.querySelector('.portal-content');
  const video = document.querySelector('#portal-video');
  const themes = {
    violet: {
      background: [8, 5, 15], smoke: [92, 26, 154], haze: [15, 6, 28], dust: [43, 26, 81],
      aura: '113,38,235', accent: '157,73,253', soft: '192,129,255', light: '228,183,255',
      hot: '247,231,255', contrast: '153,219,255', interior: ['#26173c', '#191124', '#0d0915'],
    },
    gold: {
      background: [14, 8, 5], smoke: [157, 73, 21], haze: [27, 16, 5], dust: [82, 45, 28],
      aura: '216,91,24', accent: '239,132,44', soft: '255,173,88', light: '255,209,133',
      hot: '255,242,198', contrast: '255,221,157', interior: ['#302017', '#201510', '#110c09'],
    },
    frost: {
      background: [5, 10, 15], smoke: [18, 93, 150], haze: [6, 24, 32], dust: [22, 52, 80],
      aura: '20,144,222', accent: '44,178,253', soft: '105,215,255', light: '165,235,255',
      hot: '223,254,255', contrast: '131,170,255', interior: ['#152a3a', '#111e29', '#080f17'],
    },
  };
  const backdrop = document.createElement('canvas');
  const rift = document.createElement('canvas');
  const riftContext = rift.getContext('2d');
  const clearance = 12;
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let scale = 1;
  let centerX = 0;
  let centerY = 0;
  let contentWidth = 0;
  let contentHeight = 0;
  let paintedOpening = -1;
  let rimPositions = [];
  let frame = 0;
  let previousFrame = 0;
  let changeTime = 0;
  let previousOpening = 0;
  let targetOpening = document.body.classList.contains('portal-unlocked') ? 1 : 0;
  let opening = targetOpening;
  let burstStart = -Infinity;
  let palette = currentPalette();

  function currentPalette() {
    const theme = settings.dataset.theme;
    return Object.hasOwn(themes, theme) ? themes[theme] : themes.violet;
  }

  function motionDisabled() {
    return reducedMotion.matches || settings.dataset.effects === 'reduced';
  }

  function rgba(rgb, opacity) {
    return `rgba(${rgb},${opacity})`;
  }

  function randomFrom(seed) {
    return () => {
      seed += 0x6d2b79f5;
      let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomAt(x, y) {
    let value = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
  }

  function smooth(value) {
    return value * value * (3 - 2 * value);
  }

  function mix(start, end, amount) {
    return start + (end - start) * amount;
  }

  function noise(x, y) {
    const cellX = Math.floor(x);
    const cellY = Math.floor(y);
    const localX = smooth(x - cellX);
    const localY = smooth(y - cellY);
    const top = mix(randomAt(cellX, cellY), randomAt(cellX + 1, cellY), localX);
    const bottom = mix(randomAt(cellX, cellY + 1), randomAt(cellX + 1, cellY + 1), localX);
    return mix(top, bottom, localY);
  }

  function clouds(x, y) {
    return 0.54 * noise(x, y) + 0.27 * noise(x * 2.03 + 9, y * 2.03 - 17)
      + 0.13 * noise(x * 4.19 - 23, y * 4.19 + 8)
      + 0.06 * noise(x * 8.67 + 14, y * 8.67 - 31);
  }

  function glow(context, x, y, radiusX, radiusY, rgb, opacity) {
    context.save();
    context.translate(x, y);
    context.scale(radiusX, radiusY);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, rgba(rgb, opacity));
    gradient.addColorStop(0.35, rgba(rgb, opacity * 0.52));
    gradient.addColorStop(0.7, rgba(rgb, opacity * 0.12));
    gradient.addColorStop(1, rgba(rgb, 0));
    context.fillStyle = gradient;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
  }

  function paintNebula(context) {
    const image = context.createImageData(backdrop.width, backdrop.height);
    const aspect = width / height;
    const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    const stepTone = (value) => Math.round(value / 3) * 3;

    for (let py = 0; py < image.height; py++) {
      const vertical = py / image.height;
      const y = vertical - centerY / height;
      const footer = smooth(Math.max(0, (vertical - 0.64) / 0.36));
      for (let px = 0; px < image.width; px++) {
        const x = (px / image.width - centerX / width) * aspect;
        const warp = clouds(x * 3.1 + 6, y * 2.7 + 3) - 0.5;
        const turbulence = clouds(x * 5.2 + 11 + warp * 3.9, y * 5.7 + 17 + warp * 3.2);
        const striation = clouds(x * 8.2 - y * 3.2 + 14, y * 12.5 + x * 4.1 + warp * 4.7);
        const lane = y + x * 0.38 + Math.sin(x * 4.3 + 0.4) * 0.052 + warp * 0.23;
        const band = Math.exp(-lane * lane * 25 - x * x * 1.83);
        const smoke = Math.pow(Math.max(0, turbulence * 0.7 + striation * 0.3 - 0.23), 1.7) * band;
        const haze = Math.exp(-x * x * 2.35 - y * y * 7.3) * (0.32 + turbulence * 0.68);
        const dust = Math.exp(-Math.pow((y + x * 0.31 + 0.08 + warp * 0.29) * 5.6, 2)
          - Math.pow((x + 0.42) * 1.72, 2)) * Math.pow(striation, 2.3);
        const vignette = 0.63 + 0.37 * Math.exp(-x * x * 0.65 - y * y * 2.2);
        const lowerShade = 1 - 0.56 * footer;
        const dither = (bayer[py % 4][px % 4] - 7.5) * 0.2;
        const offset = (py * image.width + px) * 4;
        for (let channel = 0; channel < 3; channel++) {
          const light = palette.background[channel] + smoke * palette.smoke[channel]
            + haze * palette.haze[channel] + dust * palette.dust[channel];
          image.data[offset + channel] = stepTone((light * vignette + dither) * lowerShade);
        }
        image.data[offset + 3] = 255;
      }
    }

    context.putImageData(image, 0, 0);
  }

  const starlight = ['soft', 'hot', 'light', 'contrast'];

  function drawStar(context, x, y, cell, color, opacity, flare = false) {
    const pixelX = Math.floor(x / cell) * cell;
    const pixelY = Math.floor(y / cell) * cell;
    if (flare) {
      context.fillStyle = rgba(color, opacity * 0.3);
      context.fillRect(pixelX - cell, pixelY, cell * 3, cell);
      context.fillRect(pixelX, pixelY - cell * 2, cell, cell * 5);
    }
    context.fillStyle = rgba(color, opacity);
    context.fillRect(pixelX, pixelY, cell, cell);
  }

  function paintBackdrop() {
    backdrop.width = Math.round(width * pixelRatio);
    backdrop.height = Math.round(height * pixelRatio);
    const context = backdrop.getContext('2d', { alpha: false });
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    paintNebula(context);

    glow(context, centerX, centerY, Math.min(width * 0.46, height * 0.66),
      height * 0.51, palette.aura, 0.16);
    const random = randomFrom(236);
    const cell = 1 / pixelRatio;
    const count = Math.min(540, Math.round(width * height / 1900));
    for (let index = 0; index < count; index++) {
      const x = random() * width;
      const y = random() * height;
      const strength = random() ** 3.7;
      const opacity = (0.09 + strength * 0.58) * (y > height * 0.77 ? 0.56 : 1);
      const color = palette[starlight[Math.floor(random() * starlight.length)]];
      drawStar(context, x, y, cell, color, opacity, strength > 0.94);
    }
  }

  const upperTip = [-32, -222];
  const lowerTip = [10, 219];
  const leftEdge = [upperTip, [-23, -175], [-53, -151], [-62, -112], [-99, -78],
    [-84, -44], [-115, -12], [-105, 18], [-83, 47], [-88, 72], [-68, 96],
    [-63, 122], [-35, 145], [-31, 166], [-7, 193], lowerTip];
  const rightEdge = [upperTip, [4, -188], [29, -166], [25, -136], [59, -117],
    [74, -80], [115, -55], [101, -30], [132, -3], [106, 20], [108, 50],
    [75, 78], [73, 106], [41, 132], [32, 161], [22, 185], lowerTip];

  // Fractions of the protected half-width and height, traced top to bottom on both sides.
  const wideTop = [-0.12, -1.22];
  const wideBottom = [0.14, 1.17];
  const leftWide = [wideTop, [-0.29, -1.11], [-0.47, -1.28], [-0.66, -1.17], [-0.85, -1.25],
    [-1.10, -1.20], [-1.12, -0.93], [-1.06, -0.66], [-1.12, -0.43], [-1.08, -0.14],
    [-1.13, 0.14], [-1.07, 0.46], [-1.12, 0.75], [-1.09, 1.14], [-0.65, 1.24], wideBottom];
  const rightWide = [wideTop, [0.08, -1.16], [0.29, -1.25], [0.48, -1.15], [0.69, -1.27],
    [0.90, -1.18], [1.12, -1.14], [1.09, -0.88], [1.15, -0.59], [1.06, -0.35], [1.13, -0.05],
    [1.08, 0.24], [1.14, 0.55], [1.08, 0.83], [1.10, 1.13], [0.64, 1.23], wideBottom];
  const branches = [
    [upperTip, [-73, -246], [-109, -251], [-133, -277], [-182, -290]],
    [upperTip, [-19, -250], [-22, -275], [4, -302]],
    [leftEdge[3], [-100, -134], [-148, -128], [-183, -158], [-232, -173], [-302, -174]],
    [leftEdge[5], [-130, -49], [-172, -32], [-224, -41], [-264, -17], [-324, -23], [-395, -8]],
    [leftEdge[6], [-147, 9], [-177, 12], [-215, 43], [-262, 59], [-290, 102]],
    [leftEdge[9], [-124, 84], [-148, 124], [-180, 138], [-213, 171], [-233, 206]],
    [leftEdge[13], [-58, 187], [-75, 215], [-96, 226], [-125, 269]],
    [rightEdge[4], [102, -147], [146, -153], [181, -177], [226, -191], [273, -227]],
    [rightEdge[5], [109, -99], [155, -88], [199, -113], [253, -122], [298, -143], [354, -154]],
    [rightEdge[8], [164, 9], [200, -7], [241, 2], [283, -18], [327, -26], [393, -13]],
    [rightEdge[10], [142, 70], [184, 67], [224, 89], [260, 100], [302, 142]],
    [rightEdge[12], [103, 140], [140, 153], [172, 180], [220, 211]],
    [lowerTip, [30, 246], [25, 266], [52, 298]],
  ];

  function splinter(points, random, variance, reference = points) {
    const jagged = [points[0]];
    for (let index = 1; index < points.length; index++) {
      const [x, y] = points[index - 1];
      const [nextX, nextY] = points[index];
      const dx = nextX - x;
      const dy = nextY - y;
      const length = Math.hypot(dx, dy) || 1;
      const referenceLength = Math.hypot(reference[index][0] - reference[index - 1][0],
        reference[index][1] - reference[index - 1][1]);
      const steps = Math.max(2, Math.round(referenceLength / 6));
      for (let step = 1; step < steps; step++) {
        const amount = (step + (random() - 0.5) * 0.55) / steps;
        const offset = (random() - 0.5) * variance;
        jagged.push([x + dx * amount - dy / length * offset, y + dy * amount + dx / length * offset]);
      }
      jagged.push(points[index]);
    }
    return jagged;
  }

  function trace(context, points, closed = false) {
    context.beginPath();
    appendPath(context, points, closed);
  }

  function appendPath(context, points, closed) {
    context.moveTo(points[0][0], points[0][1]);
    for (let index = 1; index < points.length; index++) {
      context.lineTo(points[index][0], points[index][1]);
    }
    if (closed) context.closePath();
  }

  function stroke(context, color, weight) {
    context.strokeStyle = color;
    context.lineWidth = weight;
    context.stroke();
  }

  function paintBranches(context, branchPaths, random) {
    for (const branchesAlongEdge of branchPaths) {
      const points = splinter(branchesAlongEdge.points, random, 7, branchesAlongEdge.reference);
      const [startX, startY] = points[0];
      const [endX, endY] = points.at(-1);
      const tint = context.createLinearGradient(startX, startY, endX, endY);
      tint.addColorStop(0, rgba(palette.light, 0.92));
      tint.addColorStop(0.20, rgba(palette.soft, 0.83));
      tint.addColorStop(0.68, rgba(palette.accent, 0.33));
      tint.addColorStop(1, rgba(palette.aura, 0));
      trace(context, points);
      stroke(context, rgba(palette.aura, 0.065), 17);
      stroke(context, rgba(palette.accent, 0.12), 8);
      stroke(context, rgba(palette.accent, 0.25), 2.65);
      stroke(context, tint, 1.8);

      const side = Math.sign(endX - startX);
      for (let fork = 1; fork < branchesAlongEdge.points.length - 1; fork++) {
        const [x, y] = branchesAlongEdge.points[fork];
        const direction = fork % 2 === 0 ? 1 : -1;
        const distance = 24 + random() * 40;
        const end = [x + side * distance * 1.65, y + direction * distance * 0.66];
        const split = context.createLinearGradient(x, y, end[0], end[1]);
        split.addColorStop(0, rgba(palette.soft, 0.56));
        split.addColorStop(1, rgba(palette.accent, 0));
        const twigs = splinter([[x, y], [x + side * distance * 0.46, y + direction * distance * 0.75],
          [x + side * distance * 0.9, y + direction * distance * 0.53], end], random, 4);
        trace(context, twigs);
        stroke(context, rgba(palette.accent, 0.095), 4);
        stroke(context, split, 1.15);
      }
    }
  }

  function fitVideoToRift(outline) {
    if (!video) return;
    // Match the canvas's displayed coordinates, including its rounded pixel buffer.
    const ratioX = pixelRatio * width / canvas.width;
    const ratioY = pixelRatio * height / canvas.height;
    const points = outline.map(([x, y]) => [(centerX + x * scale) * ratioX, (centerY + y * scale) * ratioY]);
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const polygon = points.map(([x, y]) => `${(x - left).toFixed(2)}px ${(y - top).toFixed(2)}px`).join(',');
    Object.assign(video.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${Math.max(...xs) - left}px`,
      height: `${Math.max(...ys) - top}px`,
      transform: 'none',
      clipPath: `polygon(${polygon})`,
    });
  }

  function paintRift(amount) {
    if (amount === paintedOpening) return;
    paintedOpening = amount;
    const context = riftContext;
    context.globalCompositeOperation = 'source-over';
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, rift.width, rift.height);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.translate(centerX, centerY);
    context.scale(scale, scale);
    context.lineJoin = 'round';
    context.lineCap = 'round';

    const protectedX = (contentWidth / 2 + clearance) / scale;
    const protectedY = (contentHeight / 2 + clearance) / scale;
    const leftTarget = leftWide.map(([x, y]) => [x * protectedX, y * protectedY]);
    const rightTarget = rightWide.map(([x, y]) => [x * protectedX, y * protectedY]);
    const morph = (edge, goal) => edge.map(([x, y], index) => [
      mix(x * 0.64, goal[index][0], amount), mix(y, goal[index][1], amount),
    ]);
    const leftPositions = morph(leftEdge, leftTarget);
    const rightPositions = morph(rightEdge, rightTarget);
    rimPositions = [...leftPositions, ...rightPositions];
    const joins = new Map([...leftEdge, ...rightEdge].map((point, index) => [point, rimPositions[index]]));
    const branchPaths = branches.map((branch) => {
      const [x, y] = branch[0];
      const [anchorX, anchorY] = joins.get(branch[0]);
      return {
        reference: branch,
        points: branch.map(([pointX, pointY]) => [
          anchorX + (pointX - x) * mix(0.64, 0.44, amount), anchorY + (pointY - y) * mix(1, 0.76, amount),
        ]),
      };
    });
    const random = randomFrom(914);
    const left = splinter(leftPositions, random, 6, leftTarget);
    const right = splinter(rightPositions, random, 6.7, rightTarget);
    const outline = [...left, ...right.slice(1, -1).reverse()];
    if (amount === 1) fitVideoToRift(outline);
    const fillWidth = Math.max(100, ...outline.map(([x]) => Math.abs(x))) + 4;
    const fillHeight = Math.max(225, ...outline.map(([, y]) => Math.abs(y))) + 4;

    // Keep the entire aperture clear, including the space around the media frame.
    context.save();
    context.beginPath();
    context.rect(-centerX / scale, -centerY / scale, width / scale, height / scale);
    appendPath(context, outline, true);
    context.clip('evenodd');
    context.globalCompositeOperation = 'screen';
    glow(context, -fillWidth * 0.40, -40, 226, 179, palette.aura, 0.46);
    glow(context, fillWidth * 0.62, 65, 212, 177, palette.aura, 0.30);
    glow(context, fillWidth * 0.56, -102, 117, 121, palette.contrast, 0.17);
    glow(context, -fillWidth * 0.68, 83, 100, 103, palette.accent, 0.31);
    glow(context, 5, 147, 117, 130, palette.accent, 0.25);

    paintBranches(context, branchPaths, random);
    trace(context, outline, true);
    stroke(context, rgba(palette.aura, 0.055), 48);
    stroke(context, rgba(palette.aura, 0.09), 31);
    stroke(context, rgba(palette.accent, 0.17), 18);

    const rim = context.createLinearGradient(-fillWidth, -145, fillWidth, 130);
    rim.addColorStop(0, rgba(palette.accent, 0.92));
    rim.addColorStop(0.19, rgba(palette.light, 1));
    rim.addColorStop(0.35, rgba(palette.soft, 0.94));
    rim.addColorStop(0.54, rgba(palette.light, 1));
    rim.addColorStop(0.70, rgba(palette.contrast, 0.98));
    rim.addColorStop(0.86, rgba(palette.soft, 0.92));
    rim.addColorStop(1, rgba(palette.accent, 0.86));
    trace(context, outline, true);
    context.shadowColor = rgba(palette.aura, 1);
    context.shadowBlur = 20 * pixelRatio * scale;
    stroke(context, rgba(palette.aura, 0.48), 10);
    context.shadowBlur = 0;
    stroke(context, rgba(palette.accent, 0.72), 7.5);
    stroke(context, rim, 5.7);
    stroke(context, rgba(palette.hot, 0.84), 2.6);

    for (const [edge, start, end] of [[right, 0.24, 0.36], [right, 0.56, 0.63], [left, 0.70, 0.83]]) {
      const arc = edge.slice(Math.floor(start * edge.length), Math.ceil(end * edge.length));
      const [x0, y0] = arc[0];
      const [x1, y1] = arc.at(-1);
      const tint = context.createLinearGradient(x0, y0, x1, y1);
      tint.addColorStop(0, rgba(palette.contrast, 0));
      tint.addColorStop(0.52, rgba(palette.contrast, 0.93));
      tint.addColorStop(1, rgba(palette.contrast, 0));
      trace(context, arc);
      stroke(context, tint, 3.7);
    }

    for (const edge of [left, right]) {
      const side = edge === left ? -1 : 1;
      for (let index = 5; index < edge.length - 9; index += 8) {
        const burst = 3 + Math.floor(random() * 7);
        const offset = 4 + random() * 12;
        const echo = edge.slice(index, index + burst).map(([x, y], position) => [
          x + side * (offset + Math.sin(position / burst * Math.PI) * 6), y - 2 + random() * 6,
        ]);
        trace(context, echo);
        stroke(context, rgba(palette.accent, 0.18), 5);
        stroke(context, rgba(palette.soft, 0.54), 1.35);
      }
    }

    for (let index = 0; index < 142; index++) {
      const [x, y] = outline[Math.floor(random() * outline.length)];
      const distance = random() ** 1.7;
      const angle = random() * Math.PI * 2;
      const sparkX = x + Math.cos(angle) * distance * 88;
      const sparkY = y + Math.sin(angle) * distance * 52;
      const strength = random() ** 3;
      drawStar(context, sparkX, sparkY, 2.45 + strength * 1.12,
        index % 8 === 0 ? palette.contrast : palette.soft, (0.12 + strength * 0.60) * (1 - 0.24 * distance));
    }
    context.restore();

    const surface = context.createLinearGradient(-fillWidth, -fillHeight * 0.65, fillWidth, fillHeight * 0.82);
    surface.addColorStop(0, palette.interior[0]);
    surface.addColorStop(0.52, palette.interior[1]);
    surface.addColorStop(1, palette.interior[2]);
    trace(context, outline, true);
    context.fillStyle = surface;
    context.fill();
  }

  const flickerRandom = randomFrom(811);
  const moteEdge = [...leftEdge, ...rightEdge];
  const motes = Array.from({ length: 22 }, (_, index) => ({
    anchor: Math.floor(flickerRandom() * moteEdge.length),
    x: (flickerRandom() - 0.5) * 64,
    y: (flickerRandom() - 0.5) * 65,
    phase: flickerRandom() * Math.PI * 2,
    speed: 0.35 + flickerRandom() * 0.7,
    color: starlight[index % starlight.length],
  }));

  const orbiters = Array.from({ length: 28 }, (_, index) => ({
    angle: flickerRandom() * Math.PI * 2,
    distance: 96 + flickerRandom() * 157,
    speed: 0.13 + flickerRandom() * 0.24,
    color: starlight[index % starlight.length],
  }));

  const burst = Array.from({ length: 62 }, (_, index) => ({
    angle: flickerRandom() * Math.PI * 2,
    distance: 86 + flickerRandom() * 265,
    life: 0.43 + flickerRandom() * 0.57,
    color: starlight[index % starlight.length],
    flare: index % 14 === 0,
  }));

  function drawPulse(timestamp) {
    const progress = (timestamp - burstStart) / 1080;
    if (progress < 0 || progress >= 1) return;
    const expansion = 1 - (1 - progress) ** 2;
    const radius = mix(26, Math.max(height * 0.68, width * 0.52), expansion);
    const strength = Math.min(1, progress * 13) * (1 - progress) ** 2;
    const cell = 1 / pixelRatio;

    view.save();
    view.globalCompositeOperation = 'screen';
    glow(view, centerX, centerY, scale * 204, scale * 166, palette.light, strength * 0.22);
    for (const [spread, power] of [[1, 1], [0.76, 0.48]]) {
      view.beginPath();
      view.ellipse(centerX, centerY, radius * spread, radius * spread * 0.67, -0.13, 0, Math.PI * 2);
      stroke(view, rgba(palette.accent, strength * power * 0.26), cell * 4);
      stroke(view, rgba(palette.light, strength * power * 0.67), cell * 0.9);
    }

    for (const spark of burst) {
      const age = progress / spark.life;
      if (age >= 1) continue;
      const travel = (1 - (1 - age) ** 2) * spark.distance * scale;
      const x = centerX + Math.cos(spark.angle) * (35 * scale + travel);
      const y = centerY + Math.sin(spark.angle) * (56 * scale + travel * 0.72) + age * age * 19;
      drawStar(view, x, y, cell, palette[spark.color], strength * (1 - age) * 0.91, spark.flare);
    }
    view.restore();
  }

  function draw(timestamp) {
    const still = motionDisabled();
    const progress = still ? 1 : Math.max(0, Math.min(1, (timestamp - changeTime) / 800));
    opening = mix(previousOpening, targetOpening, 1 - (1 - progress) ** 3);
    const time = still ? 0 : timestamp / 1000;
    const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(time * 1.25);
    view.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    view.drawImage(backdrop, 0, 0, width, height);

    const auraWidth = mix(scale * 235, contentWidth * 0.58 + 36, opening);
    glow(view, centerX, centerY, auraWidth, scale * 246,
      palette.aura, 0.12 + opening * 0.15 + pulse * 0.057);
    if (!still) drawPulse(timestamp);
    paintRift(Math.round(opening * 18) / 18);
    for (const mote of motes) {
      const [edgeX, edgeY] = rimPositions[mote.anchor];
      const wave = time * mote.speed + mote.phase;
      const brightness = (0.5 + 0.5 * Math.sin(wave * 2.2)) ** 2;
      const drift = 5 + opening * 8;
      const x = centerX + (edgeX + mote.x + Math.cos(wave) * drift) * scale;
      const y = centerY + (edgeY + mote.y + Math.sin(wave) * drift) * scale;
      drawStar(view, x, y, 1 / pixelRatio, palette[mote.color], brightness * (0.48 + 0.25 * opening));
    }

    if (!still) {
      for (const mote of orbiters) {
        const angle = mote.angle + time * mote.speed;
        const radius = scale * mote.distance;
        const shimmer = 0.12 + (0.5 + 0.5 * Math.sin(angle * 4)) ** 3 * 0.28;
        const x = centerX + Math.cos(angle) * (radius + contentWidth * opening * 0.40);
        const y = centerY + Math.sin(angle) * (radius * 0.71 + contentHeight * opening * 0.33);
        drawStar(view, x, y, 1 / pixelRatio, palette[mote.color], shimmer);
      }
    }
    view.drawImage(rift, 0, 0, width, height);
  }

  function animate(timestamp) {
    if (timestamp - previousFrame >= 31) {
      draw(timestamp);
      previousFrame = timestamp;
    }
    frame = window.requestAnimationFrame(animate);
  }

  function refreshAnimation() {
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
    if (document.hidden) return;
    draw(performance.now());
    if (!motionDisabled()) frame = window.requestAnimationFrame(animate);
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const newWidth = Math.max(3, bounds.width);
    const newHeight = Math.max(3, bounds.height);
    const contentBounds = content?.getBoundingClientRect();
    const hasContentSize = contentBounds?.width > 0 && contentBounds.height > 0;
    const newContentWidth = hasContentSize ? contentBounds.width : Math.min(newWidth * 0.75, newHeight * 1.18, 720);
    const newContentHeight = hasContentSize ? contentBounds.height : newContentWidth * 9 / 16;
    const newX = hasContentSize ? contentBounds.left - bounds.left + newContentWidth / 2 : newWidth * 0.5;
    const newY = hasContentSize ? contentBounds.top - bounds.top + newContentHeight / 2 : newHeight * 0.48;
    const compact = window.innerWidth <= 700;
    const newRatio = compact ? 1 / 2 : 1 / 3;
    if (newWidth === width && newHeight === height && newRatio === pixelRatio
      && newContentWidth === contentWidth && newContentHeight === contentHeight && newX === centerX && newY === centerY) return;
    width = newWidth;
    height = newHeight;
    contentWidth = newContentWidth;
    contentHeight = newContentHeight;
    pixelRatio = newRatio;
    scale = compact ? Math.min(width / 481, height / 625) : Math.min(width / 1030, height / 606, 1.35);
    centerX = newX;
    centerY = newY;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    rift.width = canvas.width;
    rift.height = canvas.height;
    paintedOpening = -1;
    paintBackdrop();
    refreshAnimation();
  }

  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  if (content) observer.observe(content);
  window.addEventListener('resize', resize);
  reducedMotion.addEventListener('change', refreshAnimation);
  document.addEventListener('visibilitychange', refreshAnimation);

  const settingsObserver = new MutationObserver(() => {
    const nextPalette = currentPalette();
    if (nextPalette !== palette) {
      palette = nextPalette;
      paintedOpening = -1;
      paintBackdrop();
    }
    if (motionDisabled()) burstStart = -Infinity;
    refreshAnimation();
  });
  settingsObserver.observe(settings, { attributes: true, attributeFilter: ['data-theme', 'data-effects'] });

  const stateObserver = new MutationObserver(() => {
    const active = document.body.classList.contains('portal-unlocked') ? 1 : 0;
    if (active === targetOpening) return;
    changeTime = performance.now();
    previousOpening = opening;
    targetOpening = active;
    burstStart = active && !motionDisabled() ? changeTime : -Infinity;
    if (motionDisabled() && !document.hidden) draw(changeTime);
  });
  stateObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
