// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// star map is scaled to fit the window and centred. Planets are drawn as places, each
// kind with its own palette and surface; the HUD carries the resource figure (ore),
// fuel and hull bars, the survey count and the clock; the right-hand panel is the
// discovery log. Nothing here changes the world.

import { FIELD, FONT, GATE, LOG_SHOWN, PALETTE, SCAN } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;
const LOG_PANEL = { x: 984, y: 64, width: 280 };
const NEBULA_COLORS = ['#1b2a55', '#3a1f4d', '#123a3a'];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || 400}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 400} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, radius, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, TAU);
    context.fill();
  }

  function ring(x, y, radius, width, color) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.arc(x, y, radius, 0, TAU);
    context.stroke();
  }

  function drawSpace(state, time) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.backdrop);
    gradient.addColorStop(1, PALETTE.deep);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of state.nebulas) {
      const glow = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.radius);
      glow.addColorStop(0, NEBULA_COLORS[nebula.color] + '55');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = glow;
      context.fillRect(nebula.x - nebula.radius, nebula.y - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }
    for (const star of state.stars) {
      const alpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * star.twinkle + star.phase));
      context.globalAlpha = alpha;
      context.fillStyle = star.warm ? '#ffe9c4' : '#dfe8ff';
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawGate(state, time) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 2);
    ring(GATE.x, GATE.y, GATE.dockRadius, 1.5, `rgba(79, 195, 247, ${0.25 + pulse * 0.25})`);
    ring(GATE.x, GATE.y, GATE.radius + 8, 2, '#4fc3f7');
    circle(GATE.x, GATE.y, GATE.radius, '#1c2a44');
    context.fillStyle = '#2c3a5e';
    context.fillRect(GATE.x - GATE.radius - 14, GATE.y - 6, 14, 12);
    context.fillRect(GATE.x + GATE.radius, GATE.y - 6, 14, 12);
    circle(GATE.x, GATE.y, 10, '#f2c94c');
    circle(GATE.x, GATE.y, 4, '#7a5b00');
    text('HALCYON GATE', GATE.x, GATE.y + GATE.radius + 26, 13, PALETTE.muted, 'center', 600);
    text('REFUEL', GATE.x, GATE.y + GATE.radius + 42, 11, '#4fc3f7', 'center');
  }

  /** One site's surface, by kind: each reads as a different kind of place. */
  function drawSiteBody(site) {
    const { x, y, radius: r } = site;
    if (site.kind === 'ice') {
      circle(x, y, r, '#cfe4f2');
      circle(x - r * 0.3, y - r * 0.2, r * 0.55, '#e8f3fa');
      context.strokeStyle = '#8fb8d4';
      context.lineWidth = 2;
      for (const [dx, dy, len] of [[-0.4, 0.3, 0.7], [0.2, 0.45, 0.6], [0.45, -0.3, 0.5]]) {
        context.beginPath();
        context.moveTo(x + dx * r, y + dy * r);
        context.lineTo(x + (dx + len * 0.5) * r, y + (dy + len * 0.3) * r);
        context.stroke();
      }
      ring(x, y, r + 3, 2, 'rgba(180, 220, 245, 0.5)');
    } else if (site.kind === 'station') {
      context.fillStyle = '#3a4358';
      context.fillRect(x - r - 16, y - 7, r * 2 + 32, 14);
      context.fillStyle = '#20283a';
      context.fillRect(x - r * 0.5, y - r * 0.7, r, r * 1.4);
      circle(x, y, r * 0.55, '#4a5878');
      circle(x, y, r * 0.28, '#f2c94c');
      const blink = Math.sin(site.pulse * 3) > 0 ? '#ff5a4e' : '#5a1f1a';
      circle(x + r + 16, y - 7, 3, blink);
      circle(x - r - 16, y + 7, 3, blink);
      ring(x, y, r + 10, 1.5, 'rgba(147, 161, 192, 0.6)');
    } else if (site.kind === 'volcanic') {
      circle(x, y, r, '#2b1a16');
      circle(x - r * 0.25, y - r * 0.3, r * 0.6, '#4a241c');
      context.strokeStyle = '#ff7a2f';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x, y, r * 0.55, 0.4, 2.2);
      context.stroke();
      context.beginPath();
      context.arc(x, y, r * 0.3, 2.6, 4.4);
      context.stroke();
      circle(x + r * 0.35, y + r * 0.4, 5, '#ffb347');
      ring(x, y, r + 4, 2, 'rgba(255, 122, 47, 0.55)');
    } else if (site.kind === 'garden') {
      circle(x, y, r, '#2e7d4f');
      circle(x - r * 0.3, y + r * 0.2, r * 0.5, '#57a773');
      circle(x + r * 0.35, y - r * 0.35, r * 0.4, '#3a9e63');
      context.strokeStyle = 'rgba(240, 248, 255, 0.75)';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(x, y - r * 0.1, r * 0.72, 3.4, 5.6);
      context.stroke();
      context.beginPath();
      context.arc(x, y + r * 0.25, r * 0.6, 0.2, 1.8);
      context.stroke();
      ring(x, y, r + 3, 2, 'rgba(126, 224, 129, 0.45)');
    } else if (site.kind === 'ocean') {
      circle(x, y, r, '#14457e');
      circle(x - r * 0.3, y - r * 0.2, r * 0.55, '#1e6db3');
      context.strokeStyle = 'rgba(190, 225, 255, 0.6)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x, y, r * 0.7, 0.6, 2.4);
      context.stroke();
      context.beginPath();
      context.arc(x, y, r * 0.45, 3.6, 5.2);
      context.stroke();
      circle(x, y - r * 0.82, r * 0.22, 'rgba(240, 248, 255, 0.9)');
      ring(x, y, r + 3, 2, 'rgba(120, 190, 255, 0.5)');
    } else {
      // anomaly: a violet swirl that breathes, ringed and restless.
      const breathe = 1 + 0.08 * Math.sin(site.pulse * 1.6);
      circle(x, y, r * breathe, '#2a1140');
      context.strokeStyle = '#b06ee8';
      context.lineWidth = 3;
      for (let arm = 0; arm < 3; arm += 1) {
        const start = site.pulse * 0.7 + (arm * TAU) / 3;
        context.beginPath();
        context.arc(x, y, r * 0.62, start, start + 1.5);
        context.stroke();
      }
      circle(x, y, r * 0.22, '#e8d5ff');
      ring(x, y, r + 6 + 4 * Math.sin(site.pulse * 1.6), 2, 'rgba(176, 110, 232, 0.7)');
    }
  }

  function drawSites(state) {
    for (const site of state.sites) {
      drawSiteBody(site);
      const color = site.surveyed ? PALETTE.gold : PALETTE.text;
      text(site.name, site.x, site.y - site.radius - 12, 15, color, 'center', 700);
      text(
        site.surveyed ? '✓ SURVEYED' : 'UNSCANNED',
        site.x, site.y - site.radius + 4 + site.radius * 2 + 16, 11,
        site.surveyed ? PALETTE.gold : PALETTE.muted, 'center', 600,
      );
      if (state.scanning === site) {
        ring(site.x, site.y, site.radius + SCAN.range * 0.4, 3, PALETTE.scanRing);
        context.strokeStyle = PALETTE.scanRing;
        context.lineWidth = 5;
        context.beginPath();
        context.arc(site.x, site.y, site.radius + 18, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * TAU);
        context.stroke();
        text('SCANNING…', site.x, site.y + site.radius + 34, 12, PALETTE.scanRing, 'center', 700);
      } else if (!site.surveyed) {
        const near = Math.hypot(state.ship.x - site.x, state.ship.y - site.y) < site.radius + SCAN.range;
        if (near) text('press E to scan', site.x, site.y + site.radius + 34, 12, PALETTE.scanRing, 'center', 600);
      }
    }
  }

  function drawCaches(state, time) {
    for (const cache of state.caches) {
      if (cache.taken) continue;
      const bob = Math.sin(cache.bob * 2) * 3;
      const glow = 0.5 + 0.5 * Math.sin(time * 3 + cache.bob);
      context.save();
      context.translate(cache.x, cache.y + bob);
      context.rotate(Math.PI / 4);
      context.fillStyle = `rgba(242, 201, 76, ${0.25 + glow * 0.2})`;
      context.fillRect(-14, -14, 28, 28);
      context.fillStyle = PALETTE.gold;
      context.fillRect(-8, -8, 16, 16);
      context.fillStyle = '#7a5b00';
      context.fillRect(-3, -3, 6, 6);
      context.restore();
    }
  }

  function drawAsteroids(state) {
    for (const rock of state.asteroids) {
      context.save();
      context.translate(rock.x, rock.y);
      context.rotate(rock.angle);
      context.fillStyle = '#5c6470';
      context.beginPath();
      for (let i = 0; i < rock.vertices.length; i += 1) {
        const angle = (i / rock.vertices.length) * TAU;
        const radius = rock.radius * rock.vertices[i];
        if (i === 0) context.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
        else context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      context.closePath();
      context.fill();
      context.fillStyle = '#3c434e';
      context.beginPath();
      context.arc(-rock.radius * 0.25, -rock.radius * 0.2, rock.radius * 0.3, 0, TAU);
      context.fill();
      context.restore();
    }
  }

  function drawShip(state, time) {
    const ship = state.ship;
    if (state.navTarget) {
      context.save();
      context.setLineDash([6, 8]);
      context.strokeStyle = 'rgba(126, 224, 210, 0.55)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(state.navTarget.x, state.navTarget.y);
      context.stroke();
      context.restore();
      circle(state.navTarget.x, state.navTarget.y, 6, 'rgba(126, 224, 210, 0.8)');
      ring(state.navTarget.x, state.navTarget.y, 11, 1.5, 'rgba(126, 224, 210, 0.8)');
    }
    const blink = ship.invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
    if (blink) return;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flicker = 14 + Math.random() * 8;
      context.fillStyle = '#ff9a3d';
      context.beginPath();
      context.moveTo(-12, 5);
      context.lineTo(-12 - flicker, 0);
      context.lineTo(-12, -5);
      context.closePath();
      context.fill();
      context.fillStyle = '#ffe08a';
      context.beginPath();
      context.moveTo(-12, 3);
      context.lineTo(-12 - flicker * 0.55, 0);
      context.lineTo(-12, -3);
      context.closePath();
      context.fill();
    }
    // The skiff: a dart hull, swept wings, a gold-trimmed cockpit.
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(-10, 10);
    context.lineTo(-6, 4);
    context.lineTo(-14, 0);
    context.lineTo(-6, -4);
    context.lineTo(-10, -10);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shipTrim;
    context.beginPath();
    context.arc(6, 0, 3.5, 0, TAU);
    context.fill();
    context.restore();
    if (state.docked) text('DOCKED — REFUELLING', ship.x, ship.y - 26, 11, '#4fc3f7', 'center', 700);
  }

  function bar(x, y, width, height, fraction, color, label) {
    context.fillStyle = 'rgba(0, 0, 0, 0.45)';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, width * clamp(fraction, 0, 1), height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    text(label, x, y - 6, 11, PALETTE.muted, 'left', 600);
  }

  function clockText(elapsed) {
    const total = Math.floor(elapsed);
    return `T+${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  function drawHud(state, screen) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, FIELD.width, 52);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, 52.5);
    context.lineTo(FIELD.width, 52.5);
    context.stroke();
    text(`⬡ ORE  ${state.ore}`, 20, 34, 22, PALETTE.gold, 'left', 700);
    bar(170, 30, 130, 12, state.fuel / 100, state.fuel < 25 ? PALETTE.danger : PALETTE.fuel, 'FUEL');
    bar(330, 30, 130, 12, state.hull / 100, state.hull < 30 ? PALETTE.danger : PALETTE.hull, 'HULL');
    text(`SURVEYED  ${state.surveyed}/6`, 640, 34, 20, PALETTE.text, 'center', 700);
    text(clockText(state.elapsed), 820, 34, 20, PALETTE.text, 'center');
    text(`SCORE  ${state.score}`, 1260, 34, 20, PALETTE.text, 'right', 700);
    if (screen === SCREEN_PLAY && state.surveyed < 6) {
      text('Survey all 6 sites — fly close and press E, or click a site to set course', 640, FIELD.height - 14, 14, PALETTE.muted, 'center');
    }
  }

  /** Wrap one log entry to the panel's width, at most two lines, with an ellipsis. */
  function wrapLog(entry, maxWidth) {
    context.font = `400 12px ${FONT}`;
    const words = entry.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line === '' ? word : `${line} ${word}`;
      if (context.measureText(next).width > maxWidth && line !== '') {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line !== '') lines.push(line);
    if (lines.length > 2) return [lines[0], `${lines[1].replace(/…?$/, '')}…`];
    return lines;
  }

  function drawLog(state) {
    const entries = state.log.slice(-LOG_SHOWN);
    const wrapped = entries.map((entry) => wrapLog(entry, LOG_PANEL.width - 28));
    const lineCount = wrapped.reduce((sum, lines) => sum + lines.length, 0);
    const height = 34 + lineCount * 17 + 12;
    context.fillStyle = PALETTE.panel;
    context.fillRect(LOG_PANEL.x, LOG_PANEL.y, LOG_PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(LOG_PANEL.x, LOG_PANEL.y, LOG_PANEL.width, height);
    text('DISCOVERY LOG', LOG_PANEL.x + 14, LOG_PANEL.y + 24, 13, PALETTE.gold, 'left', 700);
    let y = LOG_PANEL.y + 44;
    for (const lines of wrapped) {
      for (const line of lines) {
        text(line, LOG_PANEL.x + 14, y, 12, PALETTE.text, 'left');
        y += 17;
      }
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 120 + lines.length * 32 + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(5, 8, 18, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 64, 44, accent || PALETTE.text, 'center', 800);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 116 + i * 32, 18, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 18, PALETTE.gold, 'center', 600);
  }

  /** Paint one frame: space, the sites, the skiff, the HUD and log, then a screen panel. */
  function draw(state, screen, best, time, muted) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSpace(state, time);
    drawGate(state, time);
    drawCaches(state, time);
    drawAsteroids(state);
    drawSites(state);
    drawShip(state, time);
    drawHud(state, screen);
    drawLog(state);
    if (muted) text('MUTED — press M for sound', 1260, 76, 13, PALETTE.muted, 'right');
    if (screen === SCREEN_TITLE) {
      drawPanel(
        'VELA DRIFT',
        [
          'Survey of the Halcyon Reach — six sites, one skiff, a dwindling tank.',
          'WASD / arrows to thrust · click a site to set course · E to scan · P to pause',
          'Surveys pay ore and siphon fuel. Rocks cost hull. The Gate refuels.',
          best > 0 ? `Best survey score: ${best}` : 'No survey flown yet — the Reach is waiting.',
        ],
        'Press Space or click to launch',
        PALETTE.title,
      );
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The Reach will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      if (state.won) {
        drawPanel(
          'SURVEY COMPLETE',
          [
            `All six sites surveyed — the Halcyon Reach is charted.`,
            `Ore gathered: ${state.ore}  ·  Time: ${clockText(state.elapsed)}`,
            `Final score: ${state.score}`,
            best > 0 ? `Best survey score: ${best}` : '',
          ].filter((line) => line !== ''),
          'Press Space or click to fly again',
          PALETTE.gold,
        );
      } else {
        const reason = state.overReason === 'fuel'
          ? 'The tanks ran dry far from home.'
          : 'The hull gave out among the rocks.';
        drawPanel(
          state.overReason === 'fuel' ? 'STRANDED' : 'HULL LOST',
          [
            reason,
            `Sites surveyed: ${state.surveyed} of 6  ·  Ore gathered: ${state.ore}`,
            `Final score: ${state.score}`,
            best > 0 ? `Best survey score: ${best}` : '',
          ].filter((line) => line !== ''),
          'Press Space or click to try again',
          PALETTE.danger,
        );
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** The view transform, for converting pointer coordinates to field coordinates. */
    view,
    /** Convert client (CSS pixel) coordinates to playfield coordinates. */
    toField(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left - view.x / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
        y: (clientY - rect.top - view.y / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
      };
    },
  };
}
