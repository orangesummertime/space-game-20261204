// The game's rules and state, with no drawing and no browser in it: the skiff's thrust
// and drift, the six sites and their scans, the rocks, the caches, fuel, hull, ore, the
// discovery log and the mission clock. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react (and play sounds) without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.

import {
  ASTEROIDS, CACHES, FIELD, FUEL, GATE, HULL, LOG_MAX, ORE, SCAN, SCORE, SHIP,
  SITES, TIME_PAR,
} from './config.js';
import { range } from './random.js';

export const EVENT_DISCOVERED = 1;
export const EVENT_PICKUP = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_FUEL_LOW = 16;
export const EVENT_DOCKED = 32;
export const EVENT_SCAN_TICK = 64;

const TAU = Math.PI * 2;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A point kept clear of every site, the Gate and the log panel's edge, for a rock or cache. */
function clearSpot(random, sites, minX, maxX, minY, maxY) {
  for (let tries = 0; tries < 40; tries += 1) {
    const x = range(random, minX, maxX);
    const y = range(random, minY, maxY);
    let clear = distance(x, y, GATE.x, GATE.y) > 130;
    for (const site of sites) {
      if (distance(x, y, site.x, site.y) < site.radius + 70) clear = false;
    }
    if (clear) return { x, y };
  }
  return { x: range(random, minX, maxX), y: range(random, minY, maxY) };
}

export function createWorld(random) {
  const ship = {
    x: GATE.x + 70, y: GATE.y, vx: 0, vy: 0, angle: 0,
    thrusting: false, invulnerable: 0, docked: false,
  };
  const sites = SITES.map((site) => ({
    ...site, surveyed: false, scanProgress: 0, pulse: random() * TAU,
  }));
  const asteroids = [];
  for (let i = 0; i < ASTEROIDS.count; i += 1) {
    const spot = clearSpot(random, sites, 60, 940, 60, FIELD.height - 60);
    const angle = random() * TAU;
    const speed = range(random, 6, ASTEROIDS.maxSpeed);
    const vertices = [];
    const count = 7 + Math.floor(random() * 3);
    for (let v = 0; v < count; v += 1) vertices.push(range(random, 0.72, 1.12));
    asteroids.push({
      x: spot.x, y: spot.y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      radius: range(random, ASTEROIDS.minRadius, ASTEROIDS.maxRadius),
      spin: range(random, -0.6, 0.6), angle: random() * TAU, vertices,
    });
  }
  const caches = [];
  for (let i = 0; i < CACHES.count; i += 1) {
    const spot = clearSpot(random, sites, 80, 920, 80, FIELD.height - 80);
    caches.push({ x: spot.x, y: spot.y, taken: false, bob: random() * TAU });
  }
  const stars = [];
  for (let i = 0; i < 220; i += 1) {
    stars.push({
      x: random() * FIELD.width, y: random() * FIELD.height,
      size: range(random, 0.6, 2.2), twinkle: range(random, 0.4, 2.4),
      phase: random() * TAU, warm: random() < 0.22,
    });
  }
  const nebulas = [
    { x: 300, y: 180, radius: 320, color: 0 },
    { x: 760, y: 480, radius: 380, color: 1 },
    { x: 520, y: 640, radius: 260, color: 2 },
  ];

  const state = {
    ship, sites, asteroids, caches, stars, nebulas,
    fuel: FUEL.start, hull: HULL.start, ore: 0,
    surveyed: 0, score: 0, elapsed: 0, over: false, won: false, overReason: '',
    log: [], navTarget: null, scanning: null, scanBeep: 0, fuelWarned: false,
    docked: false,
  };

  function log(message) {
    const total = Math.floor(state.elapsed);
    const clock = `T+${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
    state.log.push(`${clock} — ${message}`);
    if (state.log.length > LOG_MAX) state.log.shift();
  }

  function reset() {
    ship.x = GATE.x + 70;
    ship.y = GATE.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = 0;
    ship.thrusting = false;
    ship.invulnerable = 0;
    for (const site of sites) {
      site.surveyed = false;
      site.scanProgress = 0;
    }
    for (const cache of caches) cache.taken = false;
    state.fuel = FUEL.start;
    state.hull = HULL.start;
    state.ore = 0;
    state.surveyed = 0;
    state.score = 0;
    state.elapsed = 0;
    state.over = false;
    state.won = false;
    state.overReason = '';
    state.log.length = 0;
    state.navTarget = null;
    state.scanning = null;
    state.fuelWarned = false;
    state.docked = false;
    log('Launch from Halcyon Gate. Six sites to survey.');
  }

  /** The nearest unsurveyed site, or null when the survey is done. */
  function nearestUnsurveyed() {
    let best = null;
    let bestDistance = Infinity;
    for (const site of sites) {
      if (site.surveyed) continue;
      const d = distance(ship.x, ship.y, site.x, site.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = site;
      }
    }
    return best;
  }

  /**
   * The autopilot's steering: a PD controller that flies the skiff to (tx, ty) and
   * brakes to a stop there. Returns a thrust vector of length 0 to 1.
   */
  function steerTo(tx, ty) {
    const dx = tx - ship.x;
    const dy = ty - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 6) return { x: 0, y: 0, arrive: true };
    // Desired speed grows with distance, capped at the skiff's top speed.
    const want = Math.min(SHIP.maxSpeed, 60 + dist * 0.55);
    const ux = dx / dist;
    const uy = dy / dist;
    const ax = ux * want - ship.vx;
    const ay = uy * want - ship.vy;
    const mag = Math.hypot(ax, ay);
    if (mag < 12) return { x: 0, y: 0, arrive: dist < 26 };
    return { x: ax / mag, y: ay / mag, arrive: false };
  }

  /** Point the skiff at a site (click) or a bare point (click on empty space). */
  function setCourse(point) {
    if (state.over) return;
    let target = null;
    for (const site of sites) {
      if (distance(point.x, point.y, site.x, site.y) < site.radius + 46) {
        target = { x: site.x, y: site.y, site };
        break;
      }
    }
    state.navTarget = target ?? { x: point.x, y: point.y, site: null };
    if (target && target.site && !target.site.surveyed
      && distance(ship.x, ship.y, target.site.x, target.site.y) < target.site.radius + SCAN.range) {
      startScan(target.site);
    }
  }

  /** Drop the current course; the skiff drifts where it is. */
  function clearCourse() {
    state.navTarget = null;
  }

  function startScan(site) {
    if (site.surveyed || state.scanning === site) return;
    state.scanning = site;
    site.scanProgress = 0;
  }

  function finishSurvey(site) {
    site.surveyed = true;
    site.scanProgress = 0;
    state.scanning = null;
    state.surveyed += 1;
    state.ore += site.yield;
    state.score += SCORE.survey + site.yield * SCORE.ore;
    state.fuel = Math.min(FUEL.max, state.fuel + FUEL.perSurvey);
    state.hull = Math.min(HULL.max, state.hull + HULL.perSurvey);
    log(`${site.name} surveyed — +${site.yield} ore, tanks siphoned.`);
    if (state.surveyed === sites.length) {
      state.over = true;
      state.won = true;
      state.overReason = 'survey';
      const bonus = Math.max(0, TIME_PAR - Math.floor(state.elapsed)) * SCORE.timeBonusPerSecond;
      state.score += bonus;
      log(`Survey complete! Time bonus +${bonus}.`);
    }
  }

  function endGame(reason) {
    state.over = true;
    state.won = false;
    state.overReason = reason;
    state.scanning = null;
    state.navTarget = null;
    if (reason === 'fuel') log('Tanks dry. The skiff drifts, dark, among the stars.');
    else if (reason === 'hull') log('Hull lost. The Reach keeps the wreck.');
  }

  /**
   * One fixed step. `thrust` is the player's vector (0 when the autopilot flies, or
   * when no key is held); `scanPressed` starts a scan when one is in reach.
   * `harmless` is the title screen's backdrop: the skiff drifts, nothing scores.
   */
  function step(dt, thrust, scanPressed, harmless) {
    let events = 0;
    state.elapsed += dt;
    for (const site of sites) site.pulse += dt;
    for (const cache of caches) cache.bob += dt;

    // The rocks drift, slow and indifferent, wrapping at the map's edge.
    for (const rock of asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < -30) rock.x = FIELD.width + 30;
      else if (rock.x > FIELD.width + 30) rock.x = -30;
      if (rock.y < -30) rock.y = FIELD.height + 30;
      else if (rock.y > FIELD.height + 30) rock.y = -30;
    }

    if (harmless) {
      // Title backdrop: the skiff wanders on autopilot between the sites.
      const target = nearestUnsurveyed() ?? sites[0];
      const steer = steerTo(target.x, target.y);
      applyThrust(dt, steer.x, steer.y);
      return events;
    }
    if (state.over) return events;

    // Steering: the player's keys win; otherwise the clicked course flies itself.
    let tx = thrust.x;
    let ty = thrust.y;
    if (tx === 0 && ty === 0 && state.navTarget) {
      const steer = steerTo(state.navTarget.x, state.navTarget.y);
      if (steer.arrive) state.navTarget = null;
      else {
        tx = steer.x;
        ty = steer.y;
      }
      // Flown to a site on a clicked course: stop there and run the scan.
      const target = state.navTarget;
      if (target?.site && !target.site.surveyed
        && distance(ship.x, ship.y, target.site.x, target.site.y) < target.site.radius + SCAN.range) {
        state.navTarget = null;
        startScan(target.site);
      }
    }
    const thrusting = tx !== 0 || ty !== 0;
    applyThrust(dt, tx, ty);

    // Thrust burns fuel; empty tanks end the mission.
    if (thrusting && state.fuel > 0) {
      state.fuel = Math.max(0, state.fuel - FUEL.drain * dt);
      if (state.fuel === 0) {
        state.navTarget = null;
        endGame('fuel');
        events |= EVENT_OVER;
        return events;
      }
      if (state.fuel < FUEL.lowWarn && !state.fuelWarned) {
        state.fuelWarned = true;
        events |= EVENT_FUEL_LOW;
      }
    }
    if (state.fuel >= FUEL.lowWarn) state.fuelWarned = false;

    // Docked at the Gate: tanks refill, and the skiff holds still.
    const gateDistance = distance(ship.x, ship.y, GATE.x, GATE.y);
    const wasDocked = state.docked;
    state.docked = gateDistance < GATE.dockRadius;
    if (state.docked && state.fuel < FUEL.max) {
      state.fuel = Math.min(FUEL.max, state.fuel + FUEL.gateRefuel * dt);
      if (!wasDocked) {
        events |= EVENT_DOCKED;
        log('Docked at Halcyon Gate — refuelling.');
      }
    }

    // Scan: E, or a click on a site in range, starts one; staying in range runs it.
    if (scanPressed) {
      for (const site of sites) {
        if (!site.surveyed && distance(ship.x, ship.y, site.x, site.y) < site.radius + SCAN.range) {
          startScan(site);
          break;
        }
      }
    }
    if (state.scanning) {
      const site = state.scanning;
      if (site.surveyed || distance(ship.x, ship.y, site.x, site.y) >= site.radius + SCAN.range + 30) {
        site.scanProgress = 0;
        state.scanning = null;
      } else {
        site.scanProgress += dt / SCAN.seconds;
        state.scanBeep += dt;
        if (state.scanBeep >= 0.22) {
          state.scanBeep = 0;
          events |= EVENT_SCAN_TICK;
        }
        if (site.scanProgress >= 1) {
          finishSurvey(site);
          events |= EVENT_DISCOVERED;
          if (state.over) events |= EVENT_OVER;
        }
      }
    }

    // Caches: fly through one to take it.
    for (const cache of caches) {
      if (!cache.taken && distance(ship.x, ship.y, cache.x, cache.y) < SHIP.radius + CACHES.radius + 4) {
        cache.taken = true;
        state.ore += ORE.cache;
        state.score += ORE.cache * SCORE.ore;
        log(`Drift cache recovered — +${ORE.cache} ore.`);
        events |= EVENT_PICKUP;
      }
    }

    // Rocks: a hit costs hull, knocks the skiff away, and grants a second of grace.
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);
    for (const rock of asteroids) {
      const d = distance(ship.x, ship.y, rock.x, rock.y);
      if (d < SHIP.radius + rock.radius && ship.invulnerable === 0) {
        state.hull = Math.max(0, state.hull - HULL.hitDamage);
        ship.invulnerable = 1.2;
        const push = Math.max(1, d);
        ship.vx += ((ship.x - rock.x) / push) * 190;
        ship.vy += ((ship.y - rock.y) / push) * 190;
        log(`Rock strike — hull ${state.hull}%.`);
        events |= EVENT_HIT;
        if (state.hull === 0) {
          endGame('hull');
          events |= EVENT_OVER;
          return events;
        }
      }
    }
    return events;
  }

  /** Move the skiff by a thrust vector for one step, bouncing softly off the map's edge. */
  function applyThrust(dt, x, y) {
    const thrusting = x !== 0 || y !== 0;
    ship.thrusting = thrusting;
    if (thrusting) {
      ship.vx += x * SHIP.accel * dt;
      ship.vy += y * SHIP.accel * dt;
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > SHIP.maxSpeed) {
        ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
        ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
      }
      ship.angle = Math.atan2(ship.vy, ship.vx);
    }
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.4; }
    else if (ship.x > FIELD.width - SHIP.radius) { ship.x = FIELD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.4; }
    else if (ship.y > FIELD.height - SHIP.radius) { ship.y = FIELD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.4; }
  }

  reset();
  return { state, reset, step, setCourse, clearCourse, startScan, nearestUnsurveyed };
}
