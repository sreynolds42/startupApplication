import React, { useEffect, useRef, useState } from 'react';

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;

  void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

// Balatro-inspired domain-warped swirl + subtle CRT scanlines/vignette
const FRAGMENT_SHADER = `
  precision mediump float;

  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_resolution;
  uniform vec3 u_colorA;
  uniform vec3 u_colorB;
  uniform float u_intensity;

  void main() {
    // Aspect-corrected centered coordinates (-1 to 1)
    vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);

    // Subtle barrel warp for that retro CRT/Balatro feel
    float r2 = dot(p, p);
    p *= 1.0 + (0.06 + 0.05 * u_intensity) * r2;

    float t = u_time * (0.35 + 0.45 * u_intensity);
    float warpStrength = 0.55 + 0.35 * u_intensity;

    // Domain warping: feed wave math back into itself for hypnotic swirls
    vec2 q = p;
    for (int i = 0; i < 2; i++) {
      float fi = float(i + 1);
      float angle = t * (0.35 / fi) + length(q) * (1.8 + 0.8 * u_intensity);
      float ca = cos(angle);
      float sa = sin(angle);
      mat2 rot = mat2(ca, -sa, sa, ca);

      q = rot * q;
      q += warpStrength * vec2(
        sin(q.y * (3.2 + fi) + t * 1.3),
        cos(q.x * (3.2 + fi) - t * 1.1)
      ) / fi;
    }

    // Swirl pattern value between 0 and 1
    float swirl = 0.5 + 0.5 * sin(
      length(q) * (4.5 + 2.0 * u_intensity) - t * 2.2 + q.x * 2.5
    );
    swirl = smoothstep(0.15, 0.85, swirl);

    // Rich dark base mixed with the two palette colors
    vec3 darkBase = vec3(0.05, 0.05, 0.08);
    vec3 palette = mix(u_colorA, u_colorB, swirl);
    vec3 col = mix(darkBase, palette, 0.42 + 0.25 * swirl);

    // Subtle scanlines + edge vignette
    float scanline = 0.94 + 0.06 * sin(gl_FragCoord.y * 1.5);
    float vignette = clamp(1.15 - r2 * 0.55, 0.25, 1.0);
    col *= scanline * vignette;

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Preset palettes (RGB values normalized from 0 to 1)

const PRESETS = {
  echo: {
    colorA: [0.02, 0.28, 0.68],
    colorB: [0.05, 0.72, 0.78],
    intensity: 0,
  },

  ignite: {
    colorA: [0.863, 0.078, 0.235],
    colorB: [1.000, 0.647, 0.000],
    intensity: 0,
  },

  home: {
    colorA: [0.00, 0.00, 0.00],
    colorB: [1, 1, 1],
    intensity: 0,
    // was going to be 0.55, but it would spaz when switching after a bit, so sticking with 0.8 for all
  },
  stats: {
    colorA: [0.06, 0.56, 0.24], // emerald green
    colorB: [0.68, 0.82, 0.08], // electric lime/chartreuse
    intensity: 0,
  },
  help: {
    colorA: [0.68, 0.24, 0.05], // burnt tangerine
    colorB: [0.14, 0.65, 0.58], // bright seafoam
    intensity: 0,
  },

  /*extra colors lol
  [0.48, 0.10, 0.68], // vivid royal purple
  [0.88, 0.16, 0.54], // hot neon magenta
// Blazing red/magenta vs. fiery gold/amber (high contrast from cyan/blue)
  colorA: [0.72, 0.06, 0.32],
    colorB: [0.48, 0.10, 0.68],
  */
};

function getPresetForRoute(pathname, ability) {
  if (pathname === '/play') {
    return ability === 'ignite' ? PRESETS.ignite : PRESETS.echo;
  }
  if (pathname === '/stats') return PRESETS.stats;
  if (pathname === '/help') return PRESETS.help;
  return PRESETS.home;
}

function toRgbCss(rgb) {
  const [r = 0, g = 0, b = 0] = rgb || [0, 0, 0];
  return `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function lerp(a, b, alpha) {
  return a + (b - a) * alpha;
}

export function ShaderBackground({ pathname = '/', activeAbility = null }) {
  const canvasRef = useRef(null);
  const abilityRef = useRef(activeAbility || 'echo');
  const fastEaseRef = useRef(false);
  const useFallbackRef = useRef(false);
  const [useCssFallback, setUseCssFallback] = useState(false);
  const [cssPreset, setCssPreset] = useState(() =>
    getPresetForRoute(pathname, activeAbility || 'echo')
  );

  // Store current target state in a ref so the animation loop reads latest values
  // without tearing down and recreating WebGL every time state changes.
  const targetRef = useRef(getPresetForRoute(pathname, abilityRef.current));

  // Listen for ability toggles dispatched from Play
  useEffect(() => {
    const handleAbilityChange = (e) => {
      abilityRef.current = e.detail;
      if (window.location.pathname === '/play') {
        const nextPreset = abilityRef.current === 'ignite' ? PRESETS.ignite : PRESETS.echo;
        targetRef.current = nextPreset;
        fastEaseRef.current = true;
        setCssPreset(nextPreset);
      }
    };

    window.addEventListener('abilityChange', handleAbilityChange);
    return () => window.removeEventListener('abilityChange', handleAbilityChange);
  }, []);

  // Update preset on route changes using the latest ability
  useEffect(() => {
    fastEaseRef.current = false;
    const nextPreset = getPresetForRoute(pathname, abilityRef.current);
    targetRef.current = nextPreset;
    setCssPreset(nextPreset);
  }, [pathname]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      powerPreference: 'default',
    });

    if (!gl) {
      // Fallback solid background if WebGL isn't available on a device
      canvas.style.backgroundColor = '#121218';
      return;
    }

    let isContextLost = false;
    const handleContextLost = (e) => {
      e.preventDefault();
      isContextLost = true;
      useFallbackRef.current = true;
      setUseCssFallback(true);
      console.warn('WebGL context lost on ShaderBackground canvas');
    };
    const handleContextRestored = () => {
      isContextLost = false;
      applyResize();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const vertShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vertShader || !fragShader) return;

    const program = gl.createProgram();
    gl.attachShader(program, vertShader);
    gl.attachShader(program, fragShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(program));
      return;
    }

    gl.useProgram(program);

    // Full-screen quad (two triangles)
    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([
        -1, -1,
         1, -1,
        -1,  1,
        -1,  1,
         1, -1,
         1,  1,
      ]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const timeLoc = gl.getUniformLocation(program, 'u_time');
    const resLoc = gl.getUniformLocation(program, 'u_resolution');
    const colorALoc = gl.getUniformLocation(program, 'u_colorA');
    const colorBLoc = gl.getUniformLocation(program, 'u_colorB');
    const intensityLoc = gl.getUniformLocation(program, 'u_intensity');

    // Current interpolated shader values
    let currentColorA = [...targetRef.current.colorA];
    let currentColorB = [...targetRef.current.colorB];
    let currentIntensity = targetRef.current.intensity;

    const isMobile =
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && window.innerWidth < 1024);

    const applyResize = () => {
      const baseDpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.0 : 1.5);
      const scale = isMobile ? 0.65 : 1.0;
      const width = Math.floor(window.innerWidth * baseDpr * scale);
      const height = Math.floor(window.innerHeight * baseDpr * scale);

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
    };

    let resizeTimer;
    const handleResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(applyResize, 120);
    };

    applyResize();
    window.addEventListener('resize', handleResize);

    let rafId;
    const startTime = performance.now();
    let lastRenderedTime = startTime;
    let slowFrameStreak = 0;
    let isPaused = document.hidden;
    const minFrameMs = isMobile ? 66 : 0;

    const handleVisibilityChange = () => {
      isPaused = document.hidden;
      if (!isPaused) {
        lastRenderedTime = performance.now();
        slowFrameStreak = 0;
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    const render = (now) => {
      if (useFallbackRef.current) return;
      rafId = requestAnimationFrame(render);
      if (isPaused || isContextLost) return;

      const rawGapMs = now - lastRenderedTime;
      if (minFrameMs > 0 && rawGapMs < minFrameMs) return;

      // On mobile, if frame intervals stay sluggish (>120ms) for 5 rendered frames in a row,
      // hand off to the lightweight CSS fallback so the tab stops degrading.
      if (isMobile && rawGapMs > 120) {
        slowFrameStreak += 1;
        if (slowFrameStreak >= 5) {
          useFallbackRef.current = true;
          setUseCssFallback(true);
          return;
        }
      } else {
        slowFrameStreak = 0;
      }

      const deltaSeconds = Math.min(rawGapMs / 1000, 0.1);
      lastRenderedTime = now;
      // Wrap in multiples of 2*PI so trig math doesn't lose mediump precision over long sessions
      const elapsedSeconds = ((now - startTime) / 1000) % 628.3185;

      const target = targetRef.current || PRESETS.home;

      // Fast speed (18) for Echo/Ignite swaps, slower (0.5) for page transitions
      // ok i changed it because it would spaz, so its just 18 for evertrhinf (for now)
      // og line here const easeSpeed = fastEaseRef.current ? 18 : 0.5;
      const easeSpeed = fastEaseRef.current ? 18 : 18;
      const ease = 1 - Math.exp(-deltaSeconds * easeSpeed);

      for (let i = 0; i < 3; i++) {
        currentColorA[i] = lerp(currentColorA[i], target.colorA[i], ease);
        currentColorB[i] = lerp(currentColorB[i], target.colorB[i], ease);
      }
      currentIntensity = lerp(currentIntensity, target.intensity, ease);

      if (
        fastEaseRef.current &&
        Math.abs(currentColorA[0] - target.colorA[0]) < 0.01 &&
        Math.abs(currentColorA[1] - target.colorA[1]) < 0.01 &&
        Math.abs(currentColorA[2] - target.colorA[2]) < 0.01
      ) {
        fastEaseRef.current = false;
      }

      gl.uniform1f(timeLoc, elapsedSeconds);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform3fv(colorALoc, currentColorA);
      gl.uniform3fv(colorBLoc, currentColorB);
      gl.uniform1f(intensityLoc, currentIntensity);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      gl.deleteBuffer(positionBuffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertShader);
      gl.deleteShader(fragShader);
    };
  }, []);

  const fallbackColorA = toRgbCss(cssPreset?.colorA);
  const fallbackColorB = toRgbCss(cssPreset?.colorB);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          display: useCssFallback ? 'none' : 'block',
          position: 'fixed',
          inset: 0,
          width: '100vw',
          height: '100vh',
          zIndex: 0,
          pointerEvents: 'none',
        }}
      />
      {useCssFallback && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100vh',
            zIndex: 0,
            pointerEvents: 'none',
            backgroundColor: '#0d0d14',
            backgroundImage: `radial-gradient(circle at 25% 25%, ${fallbackColorA} 0%, transparent 58%), radial-gradient(circle at 78% 72%, ${fallbackColorB} 0%, transparent 62%), linear-gradient(180deg, rgba(13, 13, 20, 0.45), rgba(13, 13, 20, 0.85))`,
            transition: 'background-color 0.25s ease, background-image 0.25s ease',
          }}
        />
      )}
    </>
  );
}