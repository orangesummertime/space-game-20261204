// The screenshot scenes behind ?shot=title|play|discovery|complete. Each one plays the
// real rules forward from a fresh world, steered by the same autopilot a clicked course
// uses (fly to the nearest unsurveyed site, scan in range, refuel at the Gate when the
// tanks run low), so the frame is what a real game looks like and the same seed always
// gives the same frame.

import { GATE, SCAN, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 9;
const PLAY_SECONDS = 46;
const DISCOVERY_LIMIT_SECONDS = 150;
const COMPLETE_LIMIT_SECONDS = 420;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** One autopilot step: pick a course, start a scan in range, then run the world. */
function autopilotStep(world) {
  const state = world.state;
  if (state.over) return;
  const ship = state.ship;
  if (!state.scanning) {
    // Low tanks: break off for the Gate before anything else.
    if (state.fuel < 32 && !state.docked) {
      if (!state.navTarget || distance(state.navTarget.x, state.navTarget.y, GATE.x, GATE.y) > 10) {
        world.setCourse({ x: GATE.x, y: GATE.y });
      }
    } else if (!state.navTarget) {
      const site = world.nearestUnsurveyed();
      if (site) world.setCourse({ x: site.x, y: site.y });
    }
    // Close enough to a site to scan it: stop flying and run the scan.
    for (const site of state.sites) {
      if (!site.surveyed && distance(ship.x, ship.y, site.x, site.y) < site.radius + SCAN.range) {
        world.clearCourse();
        world.startScan(site);
        break;
      }
    }
  }
  world.step(STEP, { x: 0, y: 0 }, false, false);
}

/** Run the autopilot until `done` says stop, or `limitSeconds` run out. */
function runUntil(world, limitSeconds, done) {
  const limit = Math.floor(limitSeconds / STEP);
  for (let index = 0; index < limit; index += 1) {
    autopilotStep(world);
    if (done(world.state)) break;
  }
}

/**
 * Set `world` to the named scene (title, play, discovery or complete; any other name is
 * title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    runUntil(world, PLAY_SECONDS, (state) => state.surveyed >= 1 && state.navTarget !== null);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'discovery') {
    runUntil(world, DISCOVERY_LIMIT_SECONDS, (state) => state.surveyed >= 2);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'complete') {
    runUntil(world, COMPLETE_LIMIT_SECONDS, (state) => state.over);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  for (let index = 0; index < TITLE_SECONDS / STEP; index += 1) {
    world.step(STEP, { x: 0, y: 0 }, false, true);
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
