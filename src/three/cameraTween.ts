/**
 * Scoped GSAP camera-transition controller for R3F demand-rendered scenes.
 *
 * Keeps explicit references exclusively to its own camera-position and
 * OrbitControls-target tweens so:
 *  - repeated target switches or reset clicks cancel prior owned tweens cleanly
 *    without creating conflicting animations;
 *  - every tween tick invokes `invalidate()` so `frameloop="demand"` stays smooth;
 *  - unmounting cancels only owned tweens without disturbing unrelated GSAP
 *    animations elsewhere on the page.
 */
import gsap from 'gsap';

export interface Vector3Like {
  x: number;
  y: number;
  z: number;
}

export interface OrbitControlsLike {
  target?: Vector3Like;
  update?: () => void;
}

export interface CameraTweenOptions {
  duration: number;
  ease: string;
  targetLookAt?: readonly [number, number, number];
  onUpdate?: () => void;
}

export interface CameraTweenController {
  animateTo(
    cameraPosition: Vector3Like,
    controls: OrbitControlsLike | null | undefined,
    destination: readonly [number, number, number],
    options: CameraTweenOptions
  ): void;
  killOwned(): void;
  hasActiveTweens(): boolean;
}

export function createCameraTweenController(invalidate: () => void): CameraTweenController {
  let camTween: gsap.core.Tween | null = null;
  let targetTween: gsap.core.Tween | null = null;

  const killOwned = () => {
    if (camTween) {
      camTween.kill();
      camTween = null;
    }
    if (targetTween) {
      targetTween.kill();
      targetTween = null;
    }
  };

  const animateTo = (
    cameraPosition: Vector3Like,
    controls: OrbitControlsLike | null | undefined,
    destination: readonly [number, number, number],
    options: CameraTweenOptions
  ) => {
    // Cancel only our own active camera/target tweens to prevent conflicts.
    killOwned();

    const [tx, ty, tz] = destination;
    const [lx, ly, lz] = options.targetLookAt ?? [0, 0, 0];

    const notifyFrame = options.onUpdate ?? invalidate;
    notifyFrame();

    camTween = gsap.to(cameraPosition, {
      x: tx,
      y: ty,
      z: tz,
      duration: options.duration,
      ease: options.ease,
      onUpdate: () => {
        if (controls && typeof controls.update === 'function') {
          controls.update();
        }
        notifyFrame();
      },
      onComplete: () => {
        camTween = null;
        if (controls && typeof controls.update === 'function') {
          controls.update();
        }
        notifyFrame();
      },
    });

    if (controls?.target) {
      targetTween = gsap.to(controls.target, {
        x: lx,
        y: ly,
        z: lz,
        duration: options.duration,
        ease: options.ease,
        onUpdate: () => {
          if (typeof controls.update === 'function') {
            controls.update();
          }
          notifyFrame();
        },
        onComplete: () => {
          targetTween = null;
          if (typeof controls.update === 'function') {
            controls.update();
          }
          notifyFrame();
        },
      });
    }
  };

  const hasActiveTweens = () => Boolean(camTween || targetTween);

  return {
    animateTo,
    killOwned,
    hasActiveTweens,
  };
}
