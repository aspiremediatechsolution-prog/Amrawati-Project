import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {
  CAMERA_PRESETS,
  DRONE_WAYPOINTS,
  type BlockDetails,
  type CameraPresetKey,
  type LayerKey,
} from '../data/townshipData';
import { buildTownshipScene, type ColliderBox } from '../scene/buildTownshipScene';

export interface TownshipCanvasHandle {
  setPreset: (presetKey: CameraPresetKey) => void;
  resetForSpin: () => void;
  captureScreenshot: () => void;
  setVirtualKey: (code: string, active: boolean) => void;
}

interface TownshipCanvasProps {
  visibleLayers: Record<LayerKey, boolean>;
  showLabels: boolean;
  isSpinning: boolean;
  timeOfDay: number;
  isFirstPerson: boolean;
  isDroneView: boolean;
  onStopSpin: () => void;
  onExitFirstPerson: () => void;
  onExitDroneView: () => void;
  onSelectBlock: (details: BlockDetails | null) => void;
}

const FPP_EYE_HEIGHT = 2.8;
const FPP_WALK_SPEED = 24;
const FPP_SPRINT_MULT = 2.6;
const FPP_TURN_SPEED = 1.9;
const FPP_GRAVITY = 28;
const FPP_JUMP_SPEED = 10.5;
const FPP_PLAYER_RADIUS = 1.6;

function collidesWithBuildings(
  x: number,
  z: number,
  colliders: ColliderBox[],
  visibleLayers: Record<LayerKey, boolean>,
): boolean {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!visibleLayers[c.layer]) continue;
    if (
      x + FPP_PLAYER_RADIUS > c.minX &&
      x - FPP_PLAYER_RADIUS < c.maxX &&
      z + FPP_PLAYER_RADIUS > c.minZ &&
      z - FPP_PLAYER_RADIUS < c.maxZ
    ) {
      return true;
    }
  }
  return false;
}

export const TownshipCanvas = forwardRef<TownshipCanvasHandle, TownshipCanvasProps>(
  function TownshipCanvas(
    {
      visibleLayers,
      showLabels,
      isSpinning,
      timeOfDay,
      isFirstPerson,
      isDroneView,
      onStopSpin,
      onExitFirstPerson,
      onExitDroneView,
      onSelectBlock,
    },
    ref,
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const labelsContainerRef = useRef<HTMLDivElement | null>(null);
    const layersRef = useRef<Record<LayerKey, THREE.Group> | null>(null);
    const collidersRef = useRef<ColliderBox[]>([]);
    const setTimeOfDayRef = useRef<((hour: number) => void) | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

    const [isPointerLocked, setIsPointerLocked] = useState(false);

    const visibleLayersRef = useRef(visibleLayers);
    const isSpinningRef = useRef(isSpinning);
    const showLabelsRef = useRef(showLabels);
    const timeOfDayRef = useRef(timeOfDay);
    const isFirstPersonRef = useRef(isFirstPerson);
    const isDroneViewRef = useRef(isDroneView);
    const isPointerLockedRef = useRef(isPointerLocked);
    const onStopSpinRef = useRef(onStopSpin);
    const onExitFirstPersonRef = useRef(onExitFirstPerson);
    const onExitDroneViewRef = useRef(onExitDroneView);
    const onSelectBlockRef = useRef(onSelectBlock);

    visibleLayersRef.current = visibleLayers;
    isSpinningRef.current = isSpinning;
    showLabelsRef.current = showLabels;
    timeOfDayRef.current = timeOfDay;
    isFirstPersonRef.current = isFirstPerson;
    isDroneViewRef.current = isDroneView;
    isPointerLockedRef.current = isPointerLocked;
    onStopSpinRef.current = onStopSpin;
    onExitFirstPersonRef.current = onExitFirstPerson;
    onExitDroneViewRef.current = onExitDroneView;
    onSelectBlockRef.current = onSelectBlock;

    const cameraStateRef = useRef({
      theta: CAMERA_PRESETS.aerial.theta,
      phi: CAMERA_PRESETS.aerial.phi,
      radius: CAMERA_PRESETS.aerial.radius,
      target: new THREE.Vector3(...CAMERA_PRESETS.aerial.target),
      goalTheta: CAMERA_PRESETS.aerial.theta,
      goalPhi: CAMERA_PRESETS.aerial.phi,
      goalRadius: CAMERA_PRESETS.aerial.radius,
      goalTarget: new THREE.Vector3(...CAMERA_PRESETS.aerial.target),
    });

    const fppStateRef = useRef({
      position: new THREE.Vector3(50, FPP_EYE_HEIGHT, 186),
      yaw: -1.35,
      pitch: 0.04,
      velocityY: 0,
      isGrounded: true,
      bobPhase: 0,
    });

    const droneStateRef = useRef({
      progress: 0,
      lastReportedIndex: 0,
      fov: 45,
      bankRoll: 0,
      prevYaw: 0,
      currentPos: new THREE.Vector3(...DRONE_WAYPOINTS[0].cameraPos),
      currentLook: new THREE.Vector3(...DRONE_WAYPOINTS[0].lookAt),
      posCurve: new THREE.CatmullRomCurve3(
        DRONE_WAYPOINTS.map((w) => new THREE.Vector3(...w.cameraPos)),
        true,
        'centripetal',
      ),
      lookCurve: new THREE.CatmullRomCurve3(
        DRONE_WAYPOINTS.map((w) => new THREE.Vector3(...w.lookAt)),
        true,
        'centripetal',
      ),
    });

    const pressedKeysRef = useRef<Set<string>>(new Set());
    const viewportSizeRef = useRef({ width: 1, height: 1 });

    const renderApiRef = useRef<{
      renderNow: () => void;
    } | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        setPreset(presetKey) {
          const preset = CAMERA_PRESETS[presetKey];
          const camState = cameraStateRef.current;
          const twoPi = Math.PI * 2;
          const diff =
            ((((preset.theta - camState.theta) % twoPi) + Math.PI * 3) % twoPi) - Math.PI;
          camState.goalTheta = camState.theta + diff;
          camState.goalPhi = preset.phi;
          camState.goalRadius = preset.radius;
          camState.goalTarget.set(...preset.target);
        },
        resetForSpin() {
          const preset = CAMERA_PRESETS.aerial;
          const camState = cameraStateRef.current;
          const twoPi = Math.PI * 2;
          const diff =
            ((((preset.theta - camState.theta) % twoPi) + Math.PI * 3) % twoPi) - Math.PI;
          camState.goalTheta = camState.theta + diff;
          camState.goalPhi = preset.phi;
          camState.goalRadius = preset.radius;
          camState.goalTarget.set(...preset.target);
        },
        captureScreenshot() {
          const canvas = canvasRef.current;
          if (!canvas || !renderApiRef.current) return;
          renderApiRef.current.renderNow();
          const link = document.createElement('a');
          link.download = 'amravati_3d.png';
          link.href = canvas.toDataURL('image/png');
          link.click();
        },
        setVirtualKey(code, active) {
          if (active) {
            pressedKeysRef.current.add(code);
          } else {
            pressedKeysRef.current.delete(code);
          }
        },
      }),
      [],
    );

    // Sync layer visibility whenever toggles change
    useEffect(() => {
      const layers = layersRef.current;
      if (!layers) return;
      (Object.keys(visibleLayers) as LayerKey[]).forEach((key) => {
        if (layers[key]) {
          layers[key].visible = visibleLayers[key];
        }
      });
    }, [visibleLayers]);

    // Sync 24h Day/Night slider
    useEffect(() => {
      setTimeOfDayRef.current?.(timeOfDay);
    }, [timeOfDay]);

    // Handle entering / exiting First-Person mode
    useEffect(() => {
      const camera = cameraRef.current;
      const canvas = canvasRef.current;
      pressedKeysRef.current.clear();

      if (isFirstPerson) {
        const fpp = fppStateRef.current;
        fpp.position.set(50, FPP_EYE_HEIGHT, 186);
        fpp.yaw = -1.35;
        fpp.pitch = 0.04;
        fpp.velocityY = 0;
        fpp.isGrounded = true;
        fpp.bobPhase = 0;

        if (camera) {
          camera.near = 0.35;
          camera.updateProjectionMatrix();
        }
        canvas?.focus({ preventScroll: true });
      } else {
        if (document.pointerLockElement === canvas) {
          document.exitPointerLock?.();
        }
        setIsPointerLocked(false);
        if (camera) {
          camera.near = 1;
          camera.updateProjectionMatrix();
        }
      }
    }, [isFirstPerson]);

    // Initialize Drone View start pose smoothly from current camera
    useEffect(() => {
      const camera = cameraRef.current;
      const drone = droneStateRef.current;
      if (!isDroneView) {
        if (camera && camera.fov !== 45) {
          camera.fov = 45;
          camera.updateProjectionMatrix();
        }
        return;
      }
      drone.progress = 0;
      drone.lastReportedIndex = 0;
      drone.bankRoll = 0;
      drone.fov = camera?.fov ?? 45;
      if (camera) {
        drone.currentPos.copy(camera.position);
      }
      drone.currentLook.copy(cameraStateRef.current.target);
      drone.prevYaw = Math.atan2(
        drone.currentLook.x - drone.currentPos.x,
        drone.currentLook.z - drone.currentPos.z,
      );
    }, [isDroneView]);

    // Main WebGL lifecycle
    useEffect(() => {
      const canvas = canvasRef.current;
      const labelsContainer = labelsContainerRef.current;
      if (!canvas || !labelsContainer) return;

      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      const camera = new THREE.PerspectiveCamera(45, 1, isFirstPersonRef.current ? 0.35 : 1, 7000);
      cameraRef.current = camera;

      const {
        scene,
        layers,
        labels,
        colliders,
        setTimeOfDay: applyTime,
        updateEnvironment,
        dispose,
      } = buildTownshipScene(renderer);
      layersRef.current = layers;
      collidersRef.current = colliders;
      setTimeOfDayRef.current = applyTime;
      applyTime(timeOfDayRef.current);

      (Object.keys(visibleLayers) as LayerKey[]).forEach((key) => {
        if (layers[key]) {
          layers[key].visible = visibleLayers[key];
        }
      });

      labelsContainer.replaceChildren();
      const labelNodes: Array<{ el: HTMLDivElement; pos: THREE.Vector3 }> = labels.map((item) => {
        const el = document.createElement('div');
        el.className = 'floating-label';
        el.textContent = item.text;
        labelsContainer.appendChild(el);
        return { el, pos: item.position };
      });

      const updateOrbitCamera = () => {
        const camState = cameraStateRef.current;
        camera.position.set(
          camState.target.x + camState.radius * Math.sin(camState.phi) * Math.cos(camState.theta),
          camState.target.y + camState.radius * Math.cos(camState.phi),
          camState.target.z + camState.radius * Math.sin(camState.phi) * Math.sin(camState.theta),
        );
        camera.lookAt(camState.target);
      };

      const updateFppCamera = (bobOffset = 0) => {
        const fpp = fppStateRef.current;
        camera.position.set(fpp.position.x, fpp.position.y + bobOffset, fpp.position.z);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = fpp.yaw;
        camera.rotation.x = fpp.pitch;
        camera.rotation.z = 0;
      };

      const fitViewport = () => {
        const w = Math.max(1, canvas.clientWidth || window.innerWidth);
        const h = Math.max(1, canvas.clientHeight || window.innerHeight);
        viewportSizeRef.current.width = w;
        viewportSizeRef.current.height = h;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      fitViewport();
      window.addEventListener('resize', fitViewport);
      window.visualViewport?.addEventListener('resize', fitViewport);
      const resizeObserver =
        typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fitViewport) : null;
      resizeObserver?.observe(canvas);

      const renderNow = () => {
        if (isFirstPersonRef.current) {
          updateFppCamera(0);
        } else if (isDroneViewRef.current) {
          camera.position.copy(droneStateRef.current.currentPos);
          camera.lookAt(droneStateRef.current.currentLook);
        } else {
          updateOrbitCamera();
        }
        renderer.render(scene, camera);
      };
      renderApiRef.current = { renderNow };

      const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      let prefersReducedMotion = motionQuery.matches;
      const onMotionChange = (event: MediaQueryListEvent) => {
        prefersReducedMotion = event.matches;
      };
      motionQuery.addEventListener('change', onMotionChange);

      const isUiControlFocused = (target: EventTarget | null): boolean => {
        if (!(target instanceof HTMLElement)) return false;
        const tag = target.tagName;
        return tag === 'INPUT' || tag === 'BUTTON' || tag === 'SELECT' || tag === 'TEXTAREA';
      };

      const onKeyDown = (event: KeyboardEvent) => {
        if (isDroneViewRef.current && event.key === 'Escape') {
          event.preventDefault();
          onExitDroneViewRef.current();
          return;
        }

        if (!isFirstPersonRef.current) return;

        if (event.key === 'Escape') {
          if (document.pointerLockElement !== canvas) {
            event.preventDefault();
            onExitFirstPersonRef.current();
          }
          return;
        }

        const code = event.code;
        if (isUiControlFocused(event.target) && (code === 'Space' || code === 'Enter')) {
          return;
        }

        if (
          code === 'KeyW' ||
          code === 'KeyA' ||
          code === 'KeyS' ||
          code === 'KeyD' ||
          code === 'KeyQ' ||
          code === 'KeyE' ||
          code === 'ArrowUp' ||
          code === 'ArrowDown' ||
          code === 'ArrowLeft' ||
          code === 'ArrowRight' ||
          code === 'ShiftLeft' ||
          code === 'ShiftRight' ||
          code === 'Space'
        ) {
          event.preventDefault();
          pressedKeysRef.current.add(code);
        }
      };

      const onKeyUp = (event: KeyboardEvent) => {
        pressedKeysRef.current.delete(event.code);
      };

      const onWindowBlur = () => {
        pressedKeysRef.current.clear();
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onWindowBlur);

      // Pointer Lock change & free mouse look
      const onPointerLockChange = () => {
        const locked = document.pointerLockElement === canvas;
        setIsPointerLocked(locked);
      };
      document.addEventListener('pointerlockchange', onPointerLockChange);

      const pointers = new Map<number, PointerEvent>();
      let pointerDownPos: [number, number] | null = null;
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();

      const panBy = (dx: number, dy: number) => {
        const camState = cameraStateRef.current;
        const k = camState.goalRadius * 0.0015;
        const sinT = Math.sin(camState.goalTheta);
        const cosT = Math.cos(camState.goalTheta);
        camState.goalTarget.x += (-sinT * dx - cosT * dy) * k;
        camState.goalTarget.z += (cosT * dx - sinT * dy) * k;
      };

      const pickAtNdc = (ndcX: number, ndcY: number) => {
        pointerNdc.set(ndcX, ndcY);
        raycaster.setFromCamera(pointerNdc, camera);
        const visibleGroups = scene.children.filter(
          (obj): obj is THREE.Group => obj instanceof THREE.Group && obj.visible,
        );
        const hit = raycaster
          .intersectObjects(visibleGroups, true)
          .find((item) => item.object.userData.details != null);

        onSelectBlockRef.current(
          hit ? (hit.object.userData.details as BlockDetails) : null,
        );
      };

      const pickBlockFromEvent = (event: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        pickAtNdc(
          ((event.clientX - rect.left) / rect.width) * 2 - 1,
          -((event.clientY - rect.top) / rect.height) * 2 + 1,
        );
      };

      const onPointerDown = (event: PointerEvent) => {
        if (isSpinningRef.current) {
          onStopSpinRef.current();
        }

        if (isFirstPersonRef.current) {
          canvas.focus({ preventScroll: true });
          if (document.pointerLockElement === canvas) {
            // While pointer-locked, click inspects whatever is at the center crosshair
            if (event.button === 0) {
              pickAtNdc(0, 0);
            }
            return;
          }
          if (event.pointerType === 'mouse' && event.button === 0 && canvas.requestPointerLock) {
            try {
              canvas.requestPointerLock();
            } catch {
              // Fallback to drag-look if pointer lock is blocked
            }
          }
        }

        canvas.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId, event);
        pointerDownPos = [event.clientX, event.clientY];
      };

      const onPointerUp = (event: PointerEvent) => {
        pointers.delete(event.pointerId);
        if (
          pointerDownPos &&
          Math.hypot(event.clientX - pointerDownPos[0], event.clientY - pointerDownPos[1]) < 5
        ) {
          if (isDroneViewRef.current) {
            onExitDroneViewRef.current();
          } else {
            pickBlockFromEvent(event);
          }
        }
        pointerDownPos = null;
      };

      const onPointerCancel = (event: PointerEvent) => {
        pointers.delete(event.pointerId);
      };

      const onContextMenu = (event: MouseEvent) => {
        event.preventDefault();
      };

      const onPointerMove = (event: PointerEvent) => {
        if (isFirstPersonRef.current && document.pointerLockElement === canvas) {
          const fpp = fppStateRef.current;
          fpp.yaw -= event.movementX * 0.0022;
          fpp.pitch = Math.min(1.25, Math.max(-1.25, fpp.pitch - event.movementY * 0.0022));
          return;
        }

        const prev = pointers.get(event.pointerId);
        if (!prev) return;
        const dx = event.clientX - prev.clientX;
        const dy = event.clientY - prev.clientY;

        if (isFirstPersonRef.current) {
          const fpp = fppStateRef.current;
          fpp.yaw -= dx * 0.0045;
          fpp.pitch = Math.min(1.25, Math.max(-1.25, fpp.pitch - dy * 0.0045));
          pointers.set(event.pointerId, event);
          return;
        }

        const camState = cameraStateRef.current;
        if (pointers.size === 2) {
          const other = [...pointers.values()].find((p) => p.pointerId !== event.pointerId);
          if (other) {
            const d0 = Math.hypot(prev.clientX - other.clientX, prev.clientY - other.clientY);
            const d1 = Math.hypot(event.clientX - other.clientX, event.clientY - other.clientY);
            if (d1 > 0) {
              camState.goalRadius = Math.min(
                2400,
                Math.max(55, (camState.goalRadius * d0) / d1),
              );
            }
            panBy(dx / 2, dy / 2);
          }
        } else if (event.buttons === 2 || event.shiftKey) {
          panBy(dx, dy);
        } else {
          camState.goalTheta -= dx * 0.006;
          camState.goalPhi = Math.min(1.5, Math.max(0.12, camState.goalPhi - dy * 0.006));
        }

        pointers.set(event.pointerId, event);
      };

      const onWheel = (event: WheelEvent) => {
        event.preventDefault();
        if (isFirstPersonRef.current) {
          const fpp = fppStateRef.current;
          const step = -Math.sign(event.deltaY) * 8;
          const fx = -Math.sin(fpp.yaw) * step;
          const fz = -Math.cos(fpp.yaw) * step;
          const nextX = THREE.MathUtils.clamp(fpp.position.x + fx, -720, 720);
          if (!collidesWithBuildings(nextX, fpp.position.z, collidersRef.current, visibleLayersRef.current)) {
            fpp.position.x = nextX;
          }
          const nextZ = THREE.MathUtils.clamp(fpp.position.z + fz, -480, 480);
          if (!collidesWithBuildings(fpp.position.x, nextZ, collidersRef.current, visibleLayersRef.current)) {
            fpp.position.z = nextZ;
          }
          return;
        }

        const camState = cameraStateRef.current;
        camState.goalRadius = Math.min(
          2400,
          Math.max(55, camState.goalRadius * (1 + event.deltaY * 0.001)),
        );
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerCancel);
      canvas.addEventListener('contextmenu', onContextMenu);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('wheel', onWheel, { passive: false });

      let rafId = 0;
      const startTime = performance.now();
      let prevTime = startTime;
      const projected = new THREE.Vector3();

      const animate = (now: number) => {
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;
        updateEnvironment((now - startTime) / 1000, prefersReducedMotion);

        if (isFirstPersonRef.current) {
          const fpp = fppStateRef.current;
          const keys = pressedKeysRef.current;

          const turnInput =
            (keys.has('ArrowLeft') || keys.has('KeyQ') ? 1 : 0) -
            (keys.has('ArrowRight') || keys.has('KeyE') ? 1 : 0);
          fpp.yaw += turnInput * FPP_TURN_SPEED * dt;

          const forwardInput =
            (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
            (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
          const strafeInput = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);

          let bobOffset = 0;
          if (forwardInput !== 0 || strafeInput !== 0) {
            const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight') ? FPP_SPRINT_MULT : 1;
            const speed = FPP_WALK_SPEED * sprint * dt;
            const mag = Math.hypot(forwardInput, strafeInput);
            const fNorm = forwardInput / mag;
            const sNorm = strafeInput / mag;

            const fwdX = -Math.sin(fpp.yaw);
            const fwdZ = -Math.cos(fpp.yaw);
            const rightX = Math.cos(fpp.yaw);
            const rightZ = -Math.sin(fpp.yaw);

            const moveX = (fwdX * fNorm + rightX * sNorm) * speed;
            const moveZ = (fwdZ * fNorm + rightZ * sNorm) * speed;

            const nextX = THREE.MathUtils.clamp(fpp.position.x + moveX, -720, 720);
            if (
              !collidesWithBuildings(
                nextX,
                fpp.position.z,
                collidersRef.current,
                visibleLayersRef.current,
              )
            ) {
              fpp.position.x = nextX;
            }

            const nextZ = THREE.MathUtils.clamp(fpp.position.z + moveZ, -480, 480);
            if (
              !collidesWithBuildings(
                fpp.position.x,
                nextZ,
                collidersRef.current,
                visibleLayersRef.current,
              )
            ) {
              fpp.position.z = nextZ;
            }

            if (fpp.isGrounded && !prefersReducedMotion) {
              fpp.bobPhase += dt * (sprint > 1 ? 14 : 9.5);
              bobOffset = Math.sin(fpp.bobPhase) * 0.08;
            }
          }

          if (keys.has('Space') && fpp.isGrounded) {
            fpp.velocityY = FPP_JUMP_SPEED;
            fpp.isGrounded = false;
          }

          if (!fpp.isGrounded) {
            fpp.velocityY -= FPP_GRAVITY * dt;
            fpp.position.y += fpp.velocityY * dt;
            if (fpp.position.y <= FPP_EYE_HEIGHT) {
              fpp.position.y = FPP_EYE_HEIGHT;
              fpp.velocityY = 0;
              fpp.isGrounded = true;
            }
          }

          updateFppCamera(bobOffset);
        } else if (isDroneViewRef.current) {
          const drone = droneStateRef.current;
          const totalZones = DRONE_WAYPOINTS.length;

          if (!prefersReducedMotion) {
            drone.progress = (drone.progress + dt * 0.015) % 1;
          }

          const targetPos = drone.posCurve.getPointAt(drone.progress);
          const targetLook = drone.lookCurve.getPointAt(drone.progress);

          // Smooth interpolated FOV across shots
          const exactIdx = drone.progress * totalZones;
          const idx0 = Math.floor(exactIdx) % totalZones;
          const idx1 = (idx0 + 1) % totalZones;
          const frac = exactIdx - Math.floor(exactIdx);
          const targetFov = THREE.MathUtils.lerp(
            DRONE_WAYPOINTS[idx0].fov,
            DRONE_WAYPOINTS[idx1].fov,
            frac,
          );
          const droneDamp = prefersReducedMotion ? 1 : Math.min(1, dt * 3.2);
          drone.fov = THREE.MathUtils.lerp(drone.fov, targetFov, droneDamp);
          if (Math.abs(camera.fov - drone.fov) > 0.02) {
            camera.fov = drone.fov;
            camera.updateProjectionMatrix();
          }

          drone.currentPos.lerp(targetPos, droneDamp);
          drone.currentLook.lerp(targetLook, droneDamp);

          camera.position.copy(drone.currentPos);
          camera.lookAt(drone.currentLook);

          // Gentle cinematic banking roll into horizontal turns
          if (!prefersReducedMotion && dt > 0) {
            const yaw = Math.atan2(
              drone.currentLook.x - drone.currentPos.x,
              drone.currentLook.z - drone.currentPos.z,
            );
            let dYaw = yaw - drone.prevYaw;
            if (dYaw > Math.PI) dYaw -= Math.PI * 2;
            if (dYaw < -Math.PI) dYaw += Math.PI * 2;
            drone.prevYaw = yaw;
            const targetBank = THREE.MathUtils.clamp((dYaw / dt) * 0.12, -0.055, 0.055);
            drone.bankRoll = THREE.MathUtils.lerp(drone.bankRoll, targetBank, Math.min(1, dt * 3));
            camera.rotateZ(drone.bankRoll);
          }
        } else {
          const camState = cameraStateRef.current;

          if (isSpinningRef.current && !prefersReducedMotion) {
            camState.goalTheta += 0.0028;
          }

          const damp = prefersReducedMotion ? 1 : 0.16;
          camState.theta += (camState.goalTheta - camState.theta) * damp;
          camState.phi += (camState.goalPhi - camState.phi) * damp;
          camState.radius += (camState.goalRadius - camState.radius) * damp;
          camState.target.lerp(camState.goalTarget, damp);

          updateOrbitCamera();
        }

        renderer.render(scene, camera);

        if (showLabelsRef.current) {
          const { width: w, height: h } = viewportSizeRef.current;
          for (const item of labelNodes) {
            projected.copy(item.pos).project(camera);
            const isVisible =
              projected.z < 1 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1;
            item.el.hidden = !isVisible;
            if (isVisible) {
              item.el.style.left = `${(projected.x * 0.5 + 0.5) * w}px`;
              item.el.style.top = `${(-projected.y * 0.5 + 0.5) * h}px`;
            }
          }
        }
      };

      rafId = window.requestAnimationFrame(animate);

      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', fitViewport);
        window.visualViewport?.removeEventListener('resize', fitViewport);
        resizeObserver?.disconnect();
        motionQuery.removeEventListener('change', onMotionChange);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onWindowBlur);
        document.removeEventListener('pointerlockchange', onPointerLockChange);

        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerCancel);
        canvas.removeEventListener('contextmenu', onContextMenu);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('wheel', onWheel);

        labelsContainer.replaceChildren();
        layersRef.current = null;
        collidersRef.current = [];
        setTimeOfDayRef.current = null;
        cameraRef.current = null;
        renderApiRef.current = null;
        dispose();
        renderer.dispose();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
      <>
        <canvas
          ref={canvasRef}
          tabIndex={-1}
          className="township-canvas"
          aria-label="Interactive 3D map of Amravati Township, Lucknow"
        />
        <div
          ref={labelsContainerRef}
          className="floating-labels"
          hidden={!showLabels || isDroneView}
          aria-hidden="true"
        />
        {isDroneView && (
          <div className="cinematic-frame" aria-hidden="true">
            <div className="cinema-bar cinema-bar-top" />
            <div className="cinema-vignette" />
            <div className="cinema-bar cinema-bar-bottom">
              <span className="cinema-exit-note">Tap or press Esc to exit</span>
            </div>
          </div>
        )}
        {isFirstPerson && (
          <div className="fpp-crosshair" aria-hidden="true">
            <span className="fpp-dot" />
            {!isPointerLocked && (
              <span className="fpp-lock-pill">
                Click canvas for free mouse look (Esc to release)
              </span>
            )}
          </div>
        )}
      </>
    );
  },
);
