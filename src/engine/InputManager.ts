export interface TouchState {
  moveX: number;
  moveY: number;
  jump: boolean;
  sprint: boolean;
  action: boolean;
  fire: boolean;
  web: boolean;
}

export class InputManager {
  held = new Set<string>();
  justPressed = new Set<string>();
  lookDeltaX = 0;
  lookDeltaY = 0;
  wheelDelta = 0;
  pointerDownLeft = false;
  pointerDownRight = false;
  justClickedLeft = false;
  justClickedRight = false;
  isTouchDevice = false;

  touch: TouchState = {
    moveX: 0,
    moveY: 0,
    jump: false,
    sprint: false,
    action: false,
    fire: false,
    web: false,
  };

  private canvas: HTMLCanvasElement;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private active = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  setGameplayActive(active: boolean): void {
    this.active = active;
    if (!active && document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  requestPointerLock(): void {
    if (this.isTouchDevice) return;
    try {
      const p = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Drag-look fallback works seamlessly if pointer lock is blocked
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      if (this.active) e.preventDefault();
    }
    if (!this.held.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.held.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private onBlur = (): void => {
    this.held.clear();
    this.justPressed.clear();
    this.pointerDownLeft = false;
    this.pointerDownRight = false;
    this.dragging = false;
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.active) return;
    if (e.button === 0) {
      this.pointerDownLeft = true;
      this.justClickedLeft = true;
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    } else if (e.button === 2) {
      this.pointerDownRight = true;
      this.justClickedRight = true;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.pointerDownLeft = false;
      this.dragging = false;
    } else if (e.button === 2) {
      this.pointerDownRight = false;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.active) return;
    if (document.pointerLockElement === this.canvas) {
      this.lookDeltaX += e.movementX;
      this.lookDeltaY += e.movementY;
    } else if (this.dragging || this.pointerDownRight) {
      this.lookDeltaX += e.movementX || (e.clientX - this.lastX);
      this.lookDeltaY += e.movementY || (e.clientY - this.lastY);
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.active) return;
    this.wheelDelta += Math.sign(e.deltaY);
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  getMoveAxes(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.held.has('KeyA') || this.held.has('ArrowLeft')) x -= 1;
    if (this.held.has('KeyD') || this.held.has('ArrowRight')) x += 1;
    if (this.held.has('KeyW') || this.held.has('ArrowUp')) y += 1;
    if (this.held.has('KeyS') || this.held.has('ArrowDown')) y -= 1;

    if (Math.abs(this.touch.moveX) > 0.05 || Math.abs(this.touch.moveY) > 0.05) {
      x = this.touch.moveX;
      y = this.touch.moveY;
    }

    // Standard Gamepad polling
    const pads = navigator.getGamepads?.();
    const gp = pads?.[0];
    if (gp) {
      if (Math.abs(gp.axes[0]) > 0.15) x = gp.axes[0];
      if (Math.abs(gp.axes[1]) > 0.15) y = -gp.axes[1];
      if (Math.abs(gp.axes[2]) > 0.15) this.lookDeltaX += gp.axes[2] * 14;
      if (Math.abs(gp.axes[3]) > 0.15) this.lookDeltaY += gp.axes[3] * 10;
    }

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  consumeJustPressed(code: string): boolean {
    if (this.justPressed.has(code)) {
      this.justPressed.delete(code);
      return true;
    }
    return false;
  }

  endFrame(): void {
    this.justPressed.clear();
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.wheelDelta = 0;
    this.justClickedLeft = false;
    this.justClickedRight = false;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
  }
}
