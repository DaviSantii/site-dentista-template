import { describe, it, expect } from "vitest";
import { proximaParada, paradaMaisProxima, estaEmParada, ehNovoGesto, arrasteConclui, PARADAS } from "../../src/passos";
import { beatState } from "../../src/beats";

describe("paradas do topo", () => {
  it("avança para a parada seguinte e volta para a anterior", () => {
    expect(proximaParada(0, 1)).toBe(0.25);
    expect(proximaParada(0.5, 1)).toBe(0.695);
    expect(proximaParada(0.695, -1)).toBe(0.48);
  });

  it("devolve null fora das pontas", () => {
    expect(proximaParada(1, 1)).toBeNull();
    expect(proximaParada(0, -1)).toBeNull();
  });

  it("acha a parada mais próxima", () => {
    expect(paradaMaisProxima(0.2)).toBe(0.25);
    expect(paradaMaisProxima(0.9)).toBe(1);
    expect(estaEmParada(0.481)).toBe(true);
    expect(estaEmParada(0.6)).toBe(false);
  });

  it("cada parada mostra uma frase inteira", () => {
    const frases: [number, number][] = [
      [0, 0.12],
      [0.18, 0.32],
      [0.39, 0.57],
      [0.63, 0.76],
      [0.83, 1.2],
    ];
    PARADAS.forEach((p, i) => {
      expect(beatState(p, ...frases[i]).opacity).toBe(1);
      frases.forEach((b, j) => j !== i && expect(beatState(p, ...b).opacity).toBe(0));
    });
  });
});

describe("gestos", () => {
  it("a inércia do trackpad não conta como gesto novo", () => {
    expect(ehNovoGesto(16, 30, 34)).toBe(false);
    expect(ehNovoGesto(16, 34, 34)).toBe(false);
  });

  it("pulsos da roda, pausas e força crescente contam", () => {
    expect(ehNovoGesto(70, 100, 100)).toBe(true);
    expect(ehNovoGesto(200, 5, 40)).toBe(true);
    expect(ehNovoGesto(16, 50, 30)).toBe(true);
  });

  it("o deslize do dedo conclui por distância ou por velocidade", () => {
    expect(arrasteConclui(200, 660, 600)).toBe(true);
    expect(arrasteConclui(40, 660, 60)).toBe(true);
    expect(arrasteConclui(40, 660, 600)).toBe(false);
  });
});
