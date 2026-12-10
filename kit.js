import * as THREE from 'three';

export function createInput(bindings = {}, options = {}) {
  const actions = Object.keys(bindings);
  const keyToActions = new Map();
  const buttonToActions = new Map();

  for (const action of actions) {
    const def = bindings[action] ?? {};
    for (const code of def.keys ?? []) {
      if (!keyToActions.has(code)) keyToActions.set(code, []);
      keyToActions.get(code).push(action);
    }
    for (const btn of def.gamepadButtons ?? []) {
      if (!buttonToActions.has(btn)) buttonToActions.set(btn, []);
      buttonToActions.get(btn).push(action);
    }
  }

  const keyDown = new Set();
  const simulated = new Map();
  const current = Object.fromEntries(actions.map((a) => [a, false]));
  const previous = Object.fromEntries(actions.map((a) => [a, false]));

  const onKeyDown = (event) => {
    if (!keyToActions.has(event.code)) return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    keyDown.add(event.code);
  };

  const onKeyUp = (event) => {
    keyDown.delete(event.code);
  };

  const clearKeys = () => {
    keyDown.clear();
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearKeys);

  const instance = {
    simulate(action, value, durationMs = 0) {
      if (!value) {
        simulated.delete(action);
        return;
      }
      const until = durationMs > 0 ? performance.now() + durationMs : Infinity;
      simulated.set(action, until);
    },
    update() {
      const now = performance.now();
      for (const [action, until] of simulated) {
        if (now >= until) simulated.delete(action);
      }

      const gpActive = new Set();
      if (typeof navigator !== 'undefined' && navigator.getGamepads) {
        try {
          for (const pad of navigator.getGamepads()) {
            if (!pad) continue;
            for (const [btn, list] of buttonToActions) {
              if (pad.buttons[btn]?.pressed) {
                for (const action of list) gpActive.add(action);
              }
            }
            if (pad.axes.length >= 1) {
              if (pad.axes[0] < -0.35 && current.left !== undefined) gpActive.add('left');
              if (pad.axes[0] > 0.35 && current.right !== undefined) gpActive.add('right');
            }
          }
        } catch {}
      }

      for (const action of actions) {
        previous[action] = current[action];
        const def = bindings[action] ?? {};
        const fromKey = (def.keys ?? []).some((code) => keyDown.has(code));
        const fromSim = simulated.has(action);
        const fromPad = gpActive.has(action);
        current[action] = Boolean(fromKey || fromSim || fromPad);
      }
    },
    held(action) {
      return Boolean(current[action]);
    },
    pressed(action) {
      return Boolean(current[action] && !previous[action]);
    },
    released(action) {
      return Boolean(!current[action] && previous[action]);
    },
    clear() {
      keyDown.clear();
      simulated.clear();
      for (const action of actions) {
        previous[action] = false;
        current[action] = false;
      }
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      unregister?.();
    },
  };

  const unregister = window.AuraSlice?.registerInput?.(instance);
  void options;
  return instance;
}

export function createScene({ container, background = '#211632', lights = false } = {}) {
  const scene = new THREE.Scene();
  if (background) scene.background = new THREE.Color(background);

  const width = Math.max(1, container.clientWidth || window.innerWidth);
  const height = Math.max(1, container.clientHeight || window.innerHeight);
  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  container.appendChild(renderer.domElement);

  if (lights) {
    scene.add(new THREE.HemisphereLight('#ffffff', '#444466', 1.2));
  }

  const resize = () => {
    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(container);
  window.addEventListener('resize', resize);

  const listeners = [];
  let last = performance.now();
  let rafId = 0;

  const loop = (now) => {
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    for (const fn of listeners) fn(dt);
    renderer.render(scene, camera);
  };
  rafId = requestAnimationFrame(loop);

  window.AuraSlice?.registerScene?.({ scene, camera, renderer });

  return {
    scene,
    camera,
    renderer,
    onFrame(fn) {
      listeners.push(fn);
      return () => {
        const index = listeners.indexOf(fn);
        if (index >= 0) listeners.splice(index, 1);
      };
    },
    dispose() {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      renderer.dispose();
    },
  };
}
