import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface FocusScene3DCanvasProps {
  mode: 'hub' | 'chronometer';
  progress: number;
  isRunning: boolean;
  isPaused: boolean;
  isBreak: boolean;
  shieldActive: boolean;
  theme: 'dark' | 'light';
  onFallbackRequired: () => void;
}

function isSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const renderer = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

export default function FocusScene3DCanvas({
  mode,
  progress,
  isRunning,
  isPaused,
  isBreak,
  shieldActive,
  theme,
  onFallbackRequired,
}: FocusScene3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef({
    mode,
    progress,
    isRunning,
    isPaused,
    isBreak,
    shieldActive,
    theme,
  });
  stateRef.current = {
    mode,
    progress,
    isRunning,
    isPaused,
    isBreak,
    shieldActive,
    theme,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'pan-y';

    const gl =
      canvas.getContext('webgl2', {
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      }) ||
      canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });

    if (!gl) {
      onFallbackRequired();
      return;
    }

    const isSoftwareGl = isSoftwareWebGL(gl);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        context: gl,
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      onFallbackRequired();
      return;
    }

    container.appendChild(canvas);

    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    // Centered telephoto framing: zero vertical offset & 24 deg FOV eliminates perspective distortion/detachment
    // Visible half-height at z=0 is 5.45 * tan(12 deg) = 1.158 > 1.005 dial outer radius (15% clean margin inside canvas)
    const camera = new THREE.PerspectiveCamera(24, 1, 0.5, 25);
    camera.position.set(0, 0, 5.45);
    camera.lookAt(0, 0, 0);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Clean studio lighting (crisp neutral-ivory key + cool cyan edge + soft graphite fill)
    const hemiLight = new THREE.HemisphereLight(0xf6f8fb, 0x17191f, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffdf5, 1.85);
    keyLight.position.set(2.4, 3.2, 4.8);
    scene.add(keyLight);

    const cyanRimLight = new THREE.DirectionalLight(0x69c8e8, 1.25);
    cyanRimLight.position.set(-3.2, -2.2, 3.0);
    scene.add(cyanRimLight);

    // Single shared concentric parent assembly at (0, 0, 0)
    const dialAssembly = new THREE.Group();
    scene.add(dialAssembly);

    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];

    // 1. Machined Deep Graphite Outer Structural Housing (outer radius 1.000, strict Lathe profile)
    const chassisPoints = [
      new THREE.Vector2(0.895, -0.055),
      new THREE.Vector2(0.985, -0.055),
      new THREE.Vector2(1.000, -0.032),
      new THREE.Vector2(1.000, 0.024),
      new THREE.Vector2(0.976, 0.044),
      new THREE.Vector2(0.930, 0.044),
      new THREE.Vector2(0.905, 0.018),
      new THREE.Vector2(0.905, -0.025),
    ];
    const chassisGeo = new THREE.LatheGeometry(chassisPoints, 96);
    chassisGeo.rotateX(Math.PI / 2);
    disposableGeometries.push(chassisGeo);

    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x17191f,
      metalness: 0.72,
      roughness: 0.34,
    });
    disposableMaterials.push(chassisMat);
    const chassisMesh = new THREE.Mesh(chassisGeo, chassisMat);
    dialAssembly.add(chassisMesh);

    // 2. Recessed Deep Graphite Dial Core Plate (flat high-contrast matte-satin surface at z = -0.022)
    const dialFaceGeo = new THREE.CircleGeometry(0.906, 96);
    disposableGeometries.push(dialFaceGeo);
    const dialFaceMat = new THREE.MeshStandardMaterial({
      color: 0x17191f,
      metalness: 0.28,
      roughness: 0.68,
    });
    disposableMaterials.push(dialFaceMat);
    const dialFaceMesh = new THREE.Mesh(dialFaceGeo, dialFaceMat);
    dialFaceMesh.position.z = -0.022;
    dialAssembly.add(dialFaceMesh);

    // 3. Inner Calibration Aperture Ring separating countdown HUD from progression track (r = 0.676, z = -0.012)
    const apertureGeo = new THREE.RingGeometry(0.670, 0.680, 128);
    disposableGeometries.push(apertureGeo);
    const apertureMat = new THREE.MeshBasicMaterial({
      color: 0x69c8e8,
      transparent: true,
      opacity: 0.38,
    });
    disposableMaterials.push(apertureMat);
    const apertureMesh = new THREE.Mesh(apertureGeo, apertureMat);
    apertureMesh.position.z = -0.012;
    dialAssembly.add(apertureMesh);

    // 4. Outer Stepped Luminous Gold Precision Bezel Collar (r = 0.952, tube = 0.014 -> max 0.966 inside 1.000 chassis)
    const goldBezelGeo = new THREE.TorusGeometry(0.952, 0.014, 24, 128);
    disposableGeometries.push(goldBezelGeo);
    const goldBezelMat = new THREE.MeshStandardMaterial({
      color: 0xf5c542,
      metalness: 0.88,
      roughness: 0.24,
    });
    disposableMaterials.push(goldBezelMat);
    const goldBezelMesh = new THREE.Mesh(goldBezelGeo, goldBezelMat);
    goldBezelMesh.position.z = 0.044;
    dialAssembly.add(goldBezelMesh);

    // 5. Cool Cyan Inner Bezel Calibration Hairline (r = 0.908, tube = 0.0055, z = +0.024)
    const cyanHairlineGeo = new THREE.TorusGeometry(0.908, 0.0055, 16, 128);
    disposableGeometries.push(cyanHairlineGeo);
    const cyanHairlineMat = new THREE.MeshStandardMaterial({
      color: 0x69c8e8,
      metalness: 0.45,
      roughness: 0.25,
      emissive: 0x69c8e8,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.55,
    });
    disposableMaterials.push(cyanHairlineMat);
    const cyanHairlineMesh = new THREE.Mesh(cyanHairlineGeo, cyanHairlineMat);
    cyanHairlineMesh.position.z = 0.024;
    dialAssembly.add(cyanHairlineMesh);

    // 6. 60 Precision Radial Minute & 5-Minute Markers (InstancedMesh, r = 0.848, z = +0.004)
    // Major 5-minute markers (12) + minor 1-minute markers (48), updated in color as time progresses
    const tickGeo = new THREE.BoxGeometry(1, 1, 0.008);
    disposableGeometries.push(tickGeo);
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    disposableMaterials.push(tickMat);
    const ticksMesh = new THREE.InstancedMesh(tickGeo, tickMat, 60);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 60; i += 1) {
      const isMajor = i % 5 === 0;
      // Clockwise from 12 o'clock (+Y)
      const angle = (i / 60) * Math.PI * 2;
      const radius = isMajor ? 0.854 : 0.864;
      dummy.position.set(Math.sin(angle) * radius, Math.cos(angle) * radius, 0.004);
      dummy.rotation.set(0, 0, -angle);
      dummy.scale.set(isMajor ? 0.015 : 0.007, isMajor ? 0.056 : 0.028, 1);
      dummy.updateMatrix();
      ticksMesh.setMatrixAt(i, dummy.matrix);
    }
    ticksMesh.instanceMatrix.needsUpdate = true;
    ticksMesh.computeBoundingSphere();
    dialAssembly.add(ticksMesh);

    // 7. 3D Time Progression Ring (Elapsed vs Remaining Shader Ring, r = 0.720..0.790, z = +0.012)
    const uProgress = { value: 0 };
    const uIsBreak = { value: 0 };
    const uIsPaused = { value: 0 };
    const uPulse = { value: 0 };
    const uIsHub = { value: mode === 'hub' ? 1 : 0 };

    const progressRingGeo = new THREE.RingGeometry(0.718, 0.790, 180, 1);
    disposableGeometries.push(progressRingGeo);
    const progressRingMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uProgress,
        uIsBreak,
        uIsPaused,
        uPulse,
        uIsHub,
      },
      vertexShader: `
        varying vec2 vPos;
        void main() {
          vPos = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uProgress;
        uniform float uIsBreak;
        uniform float uIsPaused;
        uniform float uPulse;
        uniform float uIsHub;
        varying vec2 vPos;

        void main() {
          float r = length(vPos);
          // Clockwise angle from 12 o'clock (+Y): 0.0 .. 1.0
          float angle = atan(vPos.x, vPos.y);
          if (angle < 0.0) angle += 6.28318530718;
          float normAngle = angle / 6.28318530718;

          // Subtle micro-segmentation (60 crisp divisions) for engineered chronometer feel
          float seg = fract(normAngle * 60.0);
          float segMask = smoothstep(0.0, 0.08, seg) * smoothstep(1.0, 0.92, seg);

          // Colors strictly locked to app palette: Gold (#F5C542), Graphite (#252A36), Cyan (#69C8E8)
          vec3 colGold = vec3(0.961, 0.773, 0.259);
          vec3 colCyan = vec3(0.412, 0.784, 0.910);
          vec3 colTrack = vec3(0.165, 0.184, 0.231);

          vec3 activeColor = mix(colGold, colCyan, uIsBreak);
          // Urgency in final 20%: clean shift toward luminous gold-cyan rim intensity (never distracting)
          float urgency = smoothstep(0.80, 1.0, uProgress) * (1.0 - uIsBreak);
          vec3 headTint = mix(activeColor, colCyan, 0.35 * urgency);

          // Inner & outer precision rim hairlines
          float edgeGlow = smoothstep(0.782, 0.790, r) + smoothstep(0.726, 0.718, r);

          if (uIsHub > 0.5) {
            // Ready Hub: calm architectural readiness track with soft cyan/gold index arc
            vec3 base = mix(colTrack, colGold * 0.65, 0.25 * segMask);
            base = mix(base, colCyan, edgeGlow * 0.28);
            gl_FragColor = vec4(base, 0.88);
            return;
          }

          float rawMask = 1.0 - smoothstep(max(0.0, uProgress - 0.0025), min(1.0, uProgress + 0.0025), normAngle);
          float elapsedMask = uProgress <= 0.0005 ? 0.0 : (uProgress >= 0.9995 ? 1.0 : rawMask);
          // Highlight near active sweep head
          float distToHead = abs(normAngle - uProgress);
          float headGlow = exp(-distToHead * 42.0) * smoothstep(0.0, 0.01, uProgress);

          vec3 elapsedCol = mix(activeColor * 0.88, headTint * 1.12, headGlow + 0.12 * uPulse * urgency);
          elapsedCol *= mix(0.86, 1.0, segMask);

          vec3 remainCol = colTrack * mix(0.82, 1.0, segMask);
          remainCol = mix(remainCol, colCyan * 0.55, edgeGlow * 0.24);

          vec3 finalCol = mix(remainCol, elapsedCol, elapsedMask);
          if (uIsPaused > 0.5) {
            finalCol = mix(finalCol, colTrack * 1.15, 0.28);
          }
          gl_FragColor = vec4(finalCol, 0.98);
        }
      `,
    });
    disposableMaterials.push(progressRingMat);
    const progressRingMesh = new THREE.Mesh(progressRingGeo, progressRingMat);
    progressRingMesh.position.z = 0.012;
    dialAssembly.add(progressRingMesh);

    // 8. Illuminated Active Position Indicator Beacon (travels along r = 0.754, z = +0.028)
    const beaconGroup = new THREE.Group();
    beaconGroup.position.z = 0.028;
    dialAssembly.add(beaconGroup);

    const beaconCoreGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.018, 32);
    beaconCoreGeo.rotateX(Math.PI / 2);
    disposableGeometries.push(beaconCoreGeo);
    const beaconCoreMat = new THREE.MeshBasicMaterial({
      color: 0xf5c542,
      toneMapped: false,
    });
    disposableMaterials.push(beaconCoreMat);
    const beaconCoreMesh = new THREE.Mesh(beaconCoreGeo, beaconCoreMat);
    beaconGroup.add(beaconCoreMesh);

    const beaconHaloGeo = new THREE.RingGeometry(0.028, 0.040, 32);
    disposableGeometries.push(beaconHaloGeo);
    const beaconHaloMat = new THREE.MeshBasicMaterial({
      color: 0x69c8e8,
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    });
    disposableMaterials.push(beaconHaloMat);
    const beaconHaloMesh = new THREE.Mesh(beaconHaloGeo, beaconHaloMat);
    beaconHaloMesh.position.z = 0.002;
    beaconGroup.add(beaconHaloMesh);

    // Pre-allocated colors for instanced markers
    const cMajorElapsed = new THREE.Color(0xf5c542);
    const cMajorRemain = new THREE.Color(0x9da6b8);
    const cMinorElapsed = new THREE.Color(0x69c8e8);
    const cMinorRemain = new THREE.Color(0x3a4150);
    const cBreakElapsed = new THREE.Color(0x69c8e8);
    const cBeaconGold = new THREE.Color(0xf5c542);
    const cBeaconCyan = new THREE.Color(0x69c8e8);
    const cChassisDark = new THREE.Color(0x17191f);
    const cChassisLight = new THREE.Color(0x1e222b);

    // ResizeObserver for crisp responsive sizing
    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    // Controlled gentle hover parallax (max +/- 0.08 rad ~ 4.5 deg so concentric assembly stays locked!)
    let pointerX = 0;
    let pointerY = 0;
    let isPointerActive = false;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rafId = 0;
    let pendingTimeoutId = 0;
    let lastTime = performance.now();
    let pulseClock = 0;
    let smoothedProgress = stateRef.current.progress;
    let disposed = false;
    let lastTickCutoff = -2;
    let lastTickBreak: boolean | null = null;
    let lastTickMode: string | null = null;

    const cancelScheduledFrames = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (pendingTimeoutId) {
        window.clearTimeout(pendingTimeoutId);
        pendingTimeoutId = 0;
      }
    };

    const scheduleAfterSoftwareDraw = (cb: () => void) => {
      if (disposed) return;
      const webglCtx = renderer.getContext();
      if (
        typeof WebGL2RenderingContext !== 'undefined' &&
        webglCtx instanceof WebGL2RenderingContext &&
        typeof webglCtx.fenceSync === 'function'
      ) {
        const sync = webglCtx.fenceSync(webglCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        webglCtx.flush();
        const poll = () => {
          pendingTimeoutId = 0;
          if (disposed) {
            if (sync) webglCtx.deleteSync(sync);
            return;
          }
          const status = sync
            ? webglCtx.getSyncParameter(sync, webglCtx.SYNC_STATUS)
            : webglCtx.ALREADY_SIGNALED;
          if (status === webglCtx.UNSIGNALED) {
            pendingTimeoutId = window.setTimeout(poll, 5);
          } else {
            if (sync) webglCtx.deleteSync(sync);
            pendingTimeoutId = window.setTimeout(cb, 80);
          }
        };
        pendingTimeoutId = window.setTimeout(poll, 5);
      } else {
        pendingTimeoutId = window.setTimeout(cb, 80);
      }
    };

    const renderFrame = (now: number) => {
      rafId = 0;
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const s = stateRef.current;
      const reduceMotion = reducedMotionQuery.matches;

      // Sync progress directly to real timer state (snap immediately on reset/restart)
      if (
        reduceMotion ||
        s.isPaused ||
        s.mode === 'hub' ||
        s.progress < smoothedProgress - 0.1
      ) {
        smoothedProgress = s.progress;
      } else {
        smoothedProgress += (s.progress - smoothedProgress) * Math.min(1, dt * 12);
        if (Math.abs(s.progress - smoothedProgress) < 0.0005) {
          smoothedProgress = s.progress;
        }
      }

      if (!reduceMotion && s.isRunning && !s.isPaused) {
        pulseClock += dt;
      }

      uProgress.value = smoothedProgress;
      uIsBreak.value = s.isBreak ? 1 : 0;
      uIsPaused.value = s.isPaused ? 1 : 0;
      uIsHub.value = s.mode === 'hub' ? 1 : 0;
      uPulse.value = 0.5 + 0.5 * Math.sin(pulseClock * 2.2);

      // Update beacon position clockwise from 12 o'clock
      const theta = smoothedProgress * Math.PI * 2;
      const beaconR = 0.754;
      beaconGroup.position.x = Math.sin(theta) * beaconR;
      beaconGroup.position.y = Math.cos(theta) * beaconR;
      beaconCoreMat.color.copy(s.isBreak ? cBeaconCyan : cBeaconGold);
      beaconHaloMat.color.copy(s.isBreak ? cBeaconGold : cBeaconCyan);
      beaconHaloMat.opacity = s.isPaused
        ? 0.35
        : s.mode === 'hub'
          ? 0.65
          : 0.72 + 0.25 * uPulse.value;

      // Update 60 precision minute / 5-minute marker colors only when cutoff or mode changes
      const elapsedTickCutoff =
        s.mode === 'chronometer' && smoothedProgress > 0
          ? Math.floor(smoothedProgress * 60)
          : -1;
      if (
        elapsedTickCutoff !== lastTickCutoff ||
        s.isBreak !== lastTickBreak ||
        s.mode !== lastTickMode
      ) {
        lastTickCutoff = elapsedTickCutoff;
        lastTickBreak = s.isBreak;
        lastTickMode = s.mode;
        for (let i = 0; i < 60; i += 1) {
          const isMajor = i % 5 === 0;
          const isElapsed = elapsedTickCutoff >= 0 && i <= elapsedTickCutoff;
          if (isElapsed) {
            ticksMesh.setColorAt(
              i,
              isMajor ? (s.isBreak ? cBreakElapsed : cMajorElapsed) : cMinorElapsed
            );
          } else {
            ticksMesh.setColorAt(i, isMajor ? cMajorRemain : cMinorRemain);
          }
        }
        if (ticksMesh.instanceColor) {
          ticksMesh.instanceColor.needsUpdate = true;
        }
      }

      // Shield perimeter cyan hairline reacts cleanly to shieldActive
      cyanHairlineMat.opacity = s.shieldActive || s.isBreak ? 0.78 : 0.28;
      cyanHairlineMat.emissiveIntensity = s.shieldActive || s.isBreak ? 0.52 : 0.14;

      // Chassis graphite tone
      chassisMat.color.copy(s.theme === 'dark' ? cChassisDark : cChassisLight);

      // Gentle bounded pointer tilt on the SINGLE shared dialAssembly (never detaches!)
      const maxTilt = reduceMotion ? 0 : 0.075;
      const targetRotY = isPointerActive ? pointerX * maxTilt : 0;
      const targetRotX = isPointerActive ? pointerY * maxTilt : 0;
      dialAssembly.rotation.y += (targetRotY - dialAssembly.rotation.y) * 0.1;
      dialAssembly.rotation.x += (targetRotX - dialAssembly.rotation.x) * 0.1;

      renderer.render(scene, camera);

      const tiltSettled =
        Math.abs(targetRotY - dialAssembly.rotation.y) < 0.0008 &&
        Math.abs(targetRotX - dialAssembly.rotation.x) < 0.0008;

      const needsContinuousFrames =
        !reduceMotion &&
        document.visibilityState === 'visible' &&
        ((s.isRunning && !s.isPaused) || !tiltSettled || isPointerActive);

      if (needsContinuousFrames) {
        if (isSoftwareGl) {
          scheduleAfterSoftwareDraw(() => {
            if (!disposed && !rafId) {
              rafId = window.requestAnimationFrame(renderFrame);
            }
          });
        } else {
          rafId = window.requestAnimationFrame(renderFrame);
        }
      }
    };

    const scheduleRender = () => {
      if (disposed || rafId || pendingTimeoutId) return;
      if (document.visibilityState === 'visible') {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      isPointerActive = true;
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      scheduleRender();
    };
    const handlePointerLeave = () => {
      isPointerActive = false;
      pointerX = 0;
      pointerY = 0;
      scheduleRender();
    };
    container.addEventListener('pointermove', handlePointerMove, { passive: true });
    container.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    container.addEventListener('pointercancel', handlePointerLeave, { passive: true });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        scheduleRender();
      } else {
        cancelScheduledFrames();
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelScheduledFrames();
      onFallbackRequired();
    };

    const handleReducedMotionChange = () => {
      scheduleRender();
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionQuery.addEventListener('change', handleReducedMotionChange);

    // Expose a clean imperative kick when React props change while idle/paused
    (container as HTMLDivElement & { __focusKickRender?: () => void }).__focusKickRender =
      scheduleRender;

    scheduleRender();

    return () => {
      disposed = true;
      cancelScheduledFrames();
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      container.removeEventListener('pointercancel', handlePointerLeave);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reducedMotionQuery.removeEventListener('change', handleReducedMotionChange);
      delete (container as HTMLDivElement & { __focusKickRender?: () => void })
        .__focusKickRender;

      scene.environment = null;
      ticksMesh.dispose();
      for (const geo of disposableGeometries) geo.dispose();
      for (const mat of disposableMaterials) mat.dispose();
      envRT.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [mode, onFallbackRequired]);

  // Trigger a clean render pass whenever state props update (even when paused/idle)
  useEffect(() => {
    const el = containerRef.current as
      | (HTMLDivElement & { __focusKickRender?: () => void })
      | null;
    el?.__focusKickRender?.();
  }, [progress, isRunning, isPaused, isBreak, shieldActive, theme]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-auto absolute inset-0 h-full w-full"
    />
  );
}
