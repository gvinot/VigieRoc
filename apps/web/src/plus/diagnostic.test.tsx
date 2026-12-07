// @vitest-environment jsdom
/**
 * « Diagnostic de la caméra », dans Plus (décision du 07/12, H142) : la caméra choisie, la
 * résolution, la mise au point proposée et appliquée, le zoom, le décodeur et le temps moyen d'une
 * lecture ; « Copier le diagnostic » met ce texte dans le presse-papiers. La caméra est simulée.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetQrDecoder } from '../scanner/decoder';
import { forgetSessionCamera } from '../scanner/useQrCamera';
import { DiagnosticCamera } from './DiagnosticCamera';

vi.mock('barcode-detector/ponyfill', () => ({
  BarcodeDetector: class {
    detect() {
      return Promise.resolve([]);
    }
  },
  prepareZXingModule: () => undefined,
}));

function fakeCamera() {
  const track = {
    label: 'camera2 0, facing back',
    stop: () => undefined,
    applyConstraints: () => Promise.resolve(),
    getSettings: () => ({ deviceId: 'cam0', width: 1920, height: 1080, zoom: 1 }),
    getCapabilities: () => ({ focusMode: ['manual', 'continuous'], zoom: { min: 1, max: 8 } }),
  };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: () => Promise.resolve(stream),
      enumerateDevices: () =>
        Promise.resolve([{ kind: 'videoinput', deviceId: 'cam0', label: track.label }]),
    },
  });
}

function renderDiagnostic() {
  render(
    <MemoryRouter initialEntries={['/plus/diagnostic-camera']}>
      <DiagnosticCamera />
    </MemoryRouter>,
  );
  return screen.getByLabelText('Diagnostic de la caméra');
}

const valueOf = (list: HTMLElement, label: string) =>
  within(list).getByText(label).nextElementSibling?.textContent;

beforeEach(() => {
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  HTMLCanvasElement.prototype.getContext = () => null;
  forgetSessionCamera();
  forgetQrDecoder();
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'mediaDevices');
});

describe('Diagnostic de la caméra', () => {
  it('ce que la caméra a obtenu, et le texte copié', async () => {
    fakeCamera();
    const user = userEvent.setup();
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const list = renderDiagnostic();
    await vi.waitFor(() => {
      expect(valueOf(list, 'Décodeur')).toBe('zxing-wasm');
    });
    expect(valueOf(list, 'État')).toBe('Caméra active');
    expect(valueOf(list, 'Caméra')).toBe('camera2 0, facing back');
    expect(valueOf(list, 'Résolution')).toBe('1920 × 1080');
    expect(valueOf(list, 'Mise au point proposée')).toBe('manuelle, continue');
    expect(valueOf(list, 'Mise au point appliquée')).toBe('continue');
    expect(valueOf(list, 'Zoom')).toBe('×1, de ×1 à ×8');
    expect(valueOf(list, 'Toucher pour la mise au point')).toBe('Non permis');
    // Une seule caméra arrière : pas de « Changer de caméra ».
    expect(screen.queryByRole('button', { name: 'Changer de caméra' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Copier le diagnostic' }));
    const text = (writeText.mock.calls[0] as unknown as [string] | undefined)?.[0] ?? '';
    expect(text.split('\n').slice(0, 4)).toEqual([
      'PeakMat · Diagnostic de la caméra',
      'État : Caméra active',
      'Caméra : camera2 0, facing back',
      'Caméras arrière reconnues : 1',
    ]);
    expect(text).toContain('Décodeur : zxing-wasm');
    expect(text).toContain("Temps moyen d'une lecture : ");
    expect(screen.getByRole('status')).toHaveProperty(
      'textContent',
      'Diagnostic copié : collez-le dans un message.',
    );
  });

  it('sans caméra : l’écran le dit, et rien ne casse', async () => {
    const list = renderDiagnostic();
    await vi.waitFor(() => {
      expect(valueOf(list, 'État')).toBe('Caméra indisponible sur cet appareil');
    });
    expect(valueOf(list, 'Résolution')).toBe('Inconnue');
    expect(valueOf(list, 'Décodeur')).toBe('Pas encore choisi');
  });
});
