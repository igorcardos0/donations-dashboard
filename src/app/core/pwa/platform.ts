/**
 * iPhone/iPad, em qualquer navegador (todos usam o WebKit lá). Não existe o
 * convite de instalação: o caminho é Compartilhar → "Adicionar à Tela de Início".
 * O iPad com iPadOS se apresenta como Mac; o que o denuncia é a tela de toque.
 */
export function isIosDevice(userAgent: string, platform: string, maxTouchPoints: number): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
}

/** Aberto como app instalado (janela própria), não numa aba do navegador. */
export function isStandalone(win: Window): boolean {
  return win.matchMedia('(display-mode: standalone)').matches || (win.navigator as { standalone?: boolean }).standalone === true;
}
