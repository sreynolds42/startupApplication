import React, { useEffect, useRef } from 'react';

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
    float warpStrength = 0.45 + 0.35 * u_intensity;

    // Domain warping: feed wave math back into itself for hypnotic swirls
    vec2 q = p;
    for (int i = 0; i < 3; i++) {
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
  default: {
    colorA: [0.16, 0.07, 0.34], // deep retro violet
    colorB: [0.06, 0.36, 0.42], // dark teal
    intensity: 0.45,
  },
  echo: {
    colorA: [0.02, 0.28, 0.68], // electric cobalt
    colorB: [0.05, 0.72, 0.78], // bright cyan
    intensity: 0.95,
  },
  ignite: {
    colorA: [0.55, 0.05, 0.08], // crimson
    colorB: [0.95, 0.36, 0.05], // blazing orange
    intensity: 1.15,
  },
};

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

  // Store current target state in a ref so the animation loop reads latest values
  // without tearing down and recreating WebGL every time state changes.
  const targetRef = useRef(PRESETS.default);

  useEffect(() => {
    if (pathname === '/play') {
      targetRef.current = activeAbility === 'ignite' ? PRESETS.ignite : PRESETS.echo;
    } else {
      targetRef.current = PRESETS.default;
    }
  }, [pathname, activeAbility]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      powerPreference: 'low-power',
    });

    if (!gl) {
      // Fallback solid background if WebGL isn't available on a device
      canvas.style.backgroundColor = '#121218';
      return;
    }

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

    const handleResize = () => {
      // Cap DPR at 1.5 so high-res phones don't overheat or drain battery
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.floor(window.innerWidth * dpr);
      const height = Math.floor(window.innerHeight * dpr);

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    let rafId;
    const startTime = performance.now();
    let lastFrameTime = startTime;

    const render = (now) => {
      const deltaSeconds = Math.min((now - lastFrameTime) / 1000, 0.1);
      lastFrameTime = now;
      const elapsedSeconds = (now - startTime) / 1000;

      const target = targetRef.current;

      // Fast, smooth exponential easing (~10-14 speed feels snappy without harsh snapping)
      const ease = 1 - Math.exp(-deltaSeconds * 12);

      for (let i = 0; i < 3; i++) {
        currentColorA[i] = lerp(currentColorA[i], target.colorA[i], ease);
        currentColorB[i] = lerp(currentColorB[i], target.colorB[i], ease);
      }
      currentIntensity = lerp(currentIntensity, target.intensity, ease);

      gl.uniform1f(timeLoc, elapsedSeconds);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform3fv(colorALoc, currentColorA);
      gl.uniform3fv(colorBLoc, currentColorB);
      gl.uniform1f(intensityLoc, currentIntensity);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      gl.deleteBuffer(positionBuffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertShader);
      gl.deleteShader(fragShader);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 0,
        pointerEvents: 'none',
      }}
    />
  );
}