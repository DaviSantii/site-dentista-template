// pontos do topo onde a rolagem para; cada um deixa uma frase inteira na tela
export const PARADAS = [0, 0.25, 0.48, 0.695, 1];

const FOLGA = 0.005;

// próxima parada na direção do gesto, ou null quando já passou da última nesse sentido
export function proximaParada(p: number, direcao: 1 | -1, paradas = PARADAS): number | null {
  if (direcao > 0) {
    const alvo = paradas.find((s) => s > p + FOLGA);
    return alvo ?? null;
  }
  for (let i = paradas.length - 1; i >= 0; i--) {
    if (paradas[i] < p - FOLGA) return paradas[i];
  }
  return null;
}

export function paradaMaisProxima(p: number, paradas = PARADAS): number {
  return paradas.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a));
}

export function estaEmParada(p: number, paradas = PARADAS): boolean {
  return paradas.some((s) => Math.abs(s - p) <= FOLGA);
}

// roda do mouse manda pulsos de mesma força; a inércia do trackpad chega em força decrescente
// e não deve contar como gesto novo
export function ehNovoGesto(intervaloMs: number, intensidade: number, anterior: number): boolean {
  // trackpad manda eventos a cada ~16 ms; pulsos da roda chegam mais espaçados
  return intervaloMs > 140 || intensidade > anterior * 1.2 || (intervaloMs > 30 && intensidade >= 40 && intensidade >= anterior);
}

// ao soltar o dedo: completa até a próxima frase se arrastou o bastante ou deu um toque rápido
export function arrasteConclui(distancia: number, alturaTela: number, ms: number): boolean {
  const d = Math.abs(distancia);
  return d > alturaTela * 0.12 || (d > 24 && d / Math.max(ms, 1) > 0.4);
}
