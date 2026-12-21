const GATE_ID = 'mobile-gate';
const HELP_ID = 'mobile-gate-help';
const BUTTON_ID = 'mobile-start';

const INITIAL_HELP = 'Toca el botón para jugar a pantalla completa en horizontal.';
const INITIAL_BUTTON = 'ENTRAR EN PANTALLA COMPLETA';
const FALLBACK_HELP =
  'El navegador no permitió la pantalla completa. Puedes añadir el juego a la pantalla de inicio y continuar con el área disponible.';
const FALLBACK_BUTTON = 'CONTINUAR CON EL ÁREA DISPONIBLE';
const RETURN_HELP = 'Toca para volver al modo de pantalla completa.';
const RETURN_BUTTON = 'VOLVER A PANTALLA COMPLETA';

/**
 * Touch-only entry gate (HTML/CSS outside the canvas). It asks for
 * document fullscreen inside the button click gesture, attempts a landscape
 * orientation lock when allowed, and degrades to an explicit fallback when
 * the Fullscreen API is absent (e.g. iPhone Safari) or rejected.
 */
export interface MobileGateEnv {
  doc: Document;
  win: Window;
}

export function isTouchDevice(win: Window = window): boolean {
  const coarse = win.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse || (win.navigator?.maxTouchPoints ?? 0) > 0;
}

export function initMobileGate(env: MobileGateEnv = { doc: document, win: window }): void {
  const { doc, win } = env;
  if (!isTouchDevice(win)) {
    return;
  }

  const gate = doc.getElementById(GATE_ID);
  const help = doc.getElementById(HELP_ID);
  const button = doc.getElementById(BUTTON_ID);
  if (!gate || !help || !button) {
    return;
  }

  const body = doc.body;
  body.classList.add('touch-device');

  let fallbackOffered = false;

  const setCopy = (helpText: string, buttonText: string): void => {
    help.textContent = helpText;
    button.textContent = buttonText;
  };

  const showGate = (helpText: string, buttonText: string): void => {
    setCopy(helpText, buttonText);
    gate.hidden = false;
  };

  const hideGate = (): void => {
    gate.hidden = true;
  };

  const syncFullscreenClass = (): void => {
    body.classList.toggle('is-fullscreen', Boolean(doc.fullscreenElement));
  };

  const offerFallback = (): void => {
    fallbackOffered = true;
    setCopy(FALLBACK_HELP, FALLBACK_BUTTON);
    gate.hidden = false;
  };

  const enterFallback = (): void => {
    fallbackOffered = false;
    body.classList.add('fullscreen-fallback');
    hideGate();
  };

  const tryOrientationLock = async (): Promise<void> => {
    try {
      const orientation = win.screen?.orientation as
        | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
        | undefined;
      if (orientation && typeof orientation.lock === 'function') {
        // Landscape lock ignores the device's auto-rotate setting, so the
        // game always turns horizontally in fullscreen.
        await orientation.lock('landscape');
      }
    } catch {
      // Orientation lock is optional and often rejected (desktop/unsupported).
    }
  };

  const requestGateFullscreen = async (): Promise<void> => {
    const root = doc.documentElement;
    const requestFullscreen = root.requestFullscreen
      ? root.requestFullscreen.bind(root)
      : null;
    if (!requestFullscreen) {
      offerFallback();
      return;
    }

    let requestResult: Promise<void> | void;
    try {
      requestResult = requestFullscreen({ navigationUI: 'hide' });
    } catch {
      offerFallback();
      return;
    }

    try {
      await requestResult;
    } catch {
      offerFallback();
      return;
    }

    if (!doc.fullscreenElement) {
      offerFallback();
      return;
    }

    syncFullscreenClass();
    await tryOrientationLock();
    hideGate();
  };

  button.addEventListener('click', () => {
    if (fallbackOffered) {
      enterFallback();
      return;
    }
    void requestGateFullscreen();
  });

  doc.addEventListener('fullscreenchange', () => {
    syncFullscreenClass();
    if (doc.fullscreenElement) {
      if (!body.classList.contains('fullscreen-fallback')) {
        hideGate();
      }
      return;
    }
    fallbackOffered = false;
    if (!body.classList.contains('fullscreen-fallback')) {
      showGate(RETURN_HELP, RETURN_BUTTON);
    }
  });

  // Touch devices get the gate immediately; the game keeps loading behind it.
  if (doc.fullscreenElement) {
    syncFullscreenClass();
    hideGate();
  } else {
    showGate(INITIAL_HELP, INITIAL_BUTTON);
  }
}
