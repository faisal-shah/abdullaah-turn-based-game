interface PointerActions {
  walk: (x: number, y: number) => void;
  steer: (x: number, z: number, sprinting: boolean) => boolean;
}

export function bindWorldPointer(world: HTMLElement, joystick: HTMLElement, actions: PointerActions): void {
  let finger: { id: number; x: number; y: number; moved: boolean; sprinting: boolean } | undefined;
  world.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || event.button !== 0 || finger) return;
    finger = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, sprinting: false };
    world.setPointerCapture(event.pointerId);
  });
  world.addEventListener('pointermove', (event) => {
    if (!finger || event.pointerId !== finger.id) return;
    const dx = event.clientX - finger.x;
    const dz = event.clientY - finger.y;
    const length = Math.hypot(dx, dz);
    if (!finger.moved && length < 8) return;
    if (!finger.moved) {
      const bounds = world.getBoundingClientRect();
      joystick.style.left = `${finger.x - bounds.left}px`;
      joystick.style.top = `${finger.y - bounds.top}px`;
      joystick.hidden = false;
      finger.moved = true;
    }
    const reach = Math.max(32, length);
    finger.sprinting = length >= (finger.sprinting ? 54 : 68);
    joystick.style.setProperty('--stick-x', `${dx / reach * 25}px`);
    joystick.style.setProperty('--stick-y', `${dz / reach * 25}px`);
    joystick.classList.toggle('sprinting', actions.steer(dx / reach, dz / reach, finger.sprinting));
  });
  function stop(event: PointerEvent): void {
    if (event.type === 'pointerup' && event.pointerType !== 'touch' && event.button === 0) {
      actions.walk(event.clientX, event.clientY);
      return;
    }
    if (!finger || event.pointerId !== finger.id) return;
    if (event.type === 'pointerup' && !finger.moved) actions.walk(event.clientX, event.clientY);
    if (finger.moved) actions.steer(0, 0, false);
    finger = undefined;
    joystick.hidden = true;
    joystick.classList.remove('sprinting');
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) world.addEventListener(event, stop);
}
