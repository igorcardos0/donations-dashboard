import { isIosDevice, isStandalone } from './platform';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

describe('app instalável: plataforma', () => {
  it('reconhece iPhone e o iPad que se apresenta como Mac', () => {
    expect(isIosDevice(IPHONE, 'iPhone', 5)).toBe(true);
    expect(isIosDevice(IPAD_AS_MAC, 'MacIntel', 5)).toBe(true);
  });

  it('não confunde Mac de verdade nem Android', () => {
    expect(isIosDevice(IPAD_AS_MAC, 'MacIntel', 0)).toBe(false);
    expect(isIosDevice(ANDROID, 'Linux armv8l', 5)).toBe(false);
  });

  it('detecta a janela do app instalado (display-mode ou navigator.standalone do iOS)', () => {
    const win = (standaloneMedia: boolean, iosStandalone?: boolean) =>
      ({ matchMedia: () => ({ matches: standaloneMedia }), navigator: { standalone: iosStandalone } }) as unknown as Window;
    expect(isStandalone(win(true))).toBe(true);
    expect(isStandalone(win(false, true))).toBe(true);
    expect(isStandalone(win(false))).toBe(false);
  });
});
