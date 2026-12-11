import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PARADAS, proximaParada, paradaMaisProxima, estaEmParada, ehNovoGesto, arrasteConclui } from "./passos";

gsap.registerPlugin(ScrollTrigger);

const suave = (t: number) => 1 - Math.pow(1 - t, 3);

type Opcoes = {
  abertura: HTMLElement;
  hero: HTMLElement;
  mobile: boolean;
  // move o vídeo no celular, onde o progresso não vem da rolagem
  setProgress: (p: number) => void;
  // na última frase, o botão do celular ganha este texto e leva até esta seção
  rotuloFinal: string;
  depois: string;
};

/** Rolagem da abertura e do topo com o vídeo: uma tela ou uma frase inteira por gesto. */
export function initTopo(o: Opcoes): Lenis {
  const lenis = o.mobile ? new Lenis({ lerp: 0.09 }) : rolagemPorGestos(o);
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  if (o.mobile) ligarCelular(o, lenis);
  return lenis;
}

function rolagemPorGestos({ hero }: Opcoes): Lenis {
  const fimHero = () => hero.offsetHeight - window.innerHeight;
  let andando = false;
  let inicioAnimacao = 0;
  let ultimoEvento = 0;
  let ultimaForca = 0;
  // gesto feito durante a animação: vale assim que ela termina, para quem rola sem parar não ficar preso
  let pendente: 0 | 1 | -1 = 0;

  // as paradas são o início da página e as frases do vídeo
  const proximaAltura = (y: number, direcao: 1 | -1): number | null => {
    const ini = hero.offsetTop;
    if (y < ini - 1) return direcao > 0 ? ini : y > 1 ? 0 : null;
    const alvo = proximaParada((y - ini) / fimHero(), direcao);
    if (alvo !== null) return ini + alvo * fimHero();
    return direcao < 0 ? 0 : null;
  };

  const irPara = (altura: number) => {
    andando = true;
    inicioAnimacao = performance.now();
    lenis.scrollTo(altura, {
      duration: 0.8,
      easing: suave,
      lock: true,
      force: true,
      onComplete: () => {
        andando = false;
        if (!pendente) return;
        const d = pendente;
        pendente = 0;
        const alvo = proximaAltura(lenis.scroll, d);
        if (alvo !== null) irPara(alvo);
      },
    });
  };

  const lenis: Lenis = new Lenis({
    lerp: 0.09,
    virtualScroll: ({ deltaY, event }) => {
      if (!(event instanceof WheelEvent) || event.ctrlKey) return true;
      const agora = performance.now();
      const forca = Math.abs(deltaY);
      const novo = ehNovoGesto(agora - ultimoEvento, forca, ultimaForca);
      ultimoEvento = agora;
      ultimaForca = forca;
      const fim = hero.offsetTop + fimHero();
      const y = lenis.scroll;
      const noTopo = y < fim - 1 || (y <= fim + 1 && deltaY < 0);
      if (!noTopo) return true;
      if (event.cancelable) event.preventDefault();
      if (forca < 4) return false;
      const direcao = deltaY > 0 ? 1 : -1;
      if (andando) {
        // os primeiros 250 ms ainda são o mesmo gesto que começou a animação
        if (novo && agora - inicioAnimacao > 250) pendente = direcao;
        return false;
      }
      // fora da animação só um gesto novo avança; o fim da inércia do trackpad não conta
      if (!novo) return false;
      const alvo = proximaAltura(y, direcao);
      if (alvo === null) return deltaY > 0;
      irPara(alvo);
      return false;
    },
  });

  // se a rolagem parar entre duas frases (barra de rolagem, teclado), completa até a mais próxima
  let espera = 0;
  lenis.on("scroll", () => {
    clearTimeout(espera);
    espera = window.setTimeout(() => {
      const ini = hero.offsetTop;
      const y = lenis.scroll;
      if (andando || lenis.isScrolling || y <= 0 || y >= ini + fimHero() - 1) return;
      if (y < ini - 1) return irPara(y < ini / 2 ? 0 : ini);
      const p = (y - ini) / fimHero();
      if (!estaEmParada(p)) irPara(ini + paradaMaisProxima(p) * fimHero());
    }, 160);
  });

  return lenis;
}

/** No celular a abertura e o vídeo ocupam uma tela cada; o botão e o dedo passam as frases. */
function ligarCelular(o: Opcoes, lenis: Lenis) {
  const { hero, abertura } = o;
  hero.classList.add("hero--botao");
  medirTela();

  const avancar = hero.querySelector<HTMLButtonElement>(".hero__avancar")!;
  const rotulo = avancar.querySelector<HTMLElement>(".hero__avancar-texto")!;
  const contador = avancar.querySelector<HTMLElement>(".hero__avancar-conta")!;
  const estado = { p: 0 };

  const atualiza = () => {
    const i = PARADAS.indexOf(paradaMaisProxima(estado.p));
    const ultima = i === PARADAS.length - 1;
    rotulo.textContent = ultima ? o.rotuloFinal : "Próximo";
    contador.textContent = ultima ? "↓" : `${i + 1} / ${PARADAS.length}`;
    avancar.classList.toggle("is-ultima", ultima);
  };
  atualiza();

  const animarAte = (alvo: number, duracao = 1.2) => {
    gsap.killTweensOf(estado);
    gsap.to(estado, {
      p: alvo,
      duration: duracao,
      ease: "power2.inOut",
      onUpdate: () => o.setProgress(estado.p),
      onComplete: atualiza,
    });
  };

  avancar.addEventListener("click", () => {
    if (gsap.isTweening(estado)) return;
    const alvo = proximaParada(estado.p, 1);
    if (alvo === null) lenis.scrollTo(o.depois, { offset: -70 });
    else animarAte(alvo);
  });

  // da abertura para o vídeo um deslize troca a tela inteira, para nenhuma das duas ficar pela metade
  let trocando = false;
  const trocarTela = (altura: number) => {
    if (trocando) return;
    trocando = true;
    lenis.scrollTo(altura, { duration: 0.8, easing: suave, lock: true, force: true, onComplete: () => (trocando = false) });
  };
  let dedo: number | null = null;
  abertura.addEventListener(
    "touchstart",
    (e) => (dedo = e.touches.length === 1 && window.scrollY <= 1 ? e.touches[0].clientY : null),
    { passive: true },
  );
  abertura.addEventListener(
    "touchmove",
    (e) => {
      if (dedo === null) return;
      const dy = dedo - e.touches[0].clientY;
      if (dy < 2 && !trocando) return;
      if (e.cancelable) e.preventDefault();
      if (dy > 10) trocarTela(hero.offsetTop);
    },
    { passive: false },
  );

  // se a página parar entre as duas telas, encaixa na mais próxima
  let tocando = false;
  let encaixe = 0;
  const encaixar = () => {
    clearTimeout(encaixe);
    encaixe = window.setTimeout(() => {
      const y = window.scrollY;
      const ini = hero.offsetTop;
      if (tocando || trocando || y <= 1 || y >= ini - 1) return;
      trocarTela(y < ini / 2 ? 0 : ini);
    }, 180);
  };
  window.addEventListener("scroll", encaixar, { passive: true });
  window.addEventListener("touchstart", () => (tocando = true), { passive: true });
  for (const fim of ["touchend", "touchcancel"]) {
    window.addEventListener(fim, () => {
      tocando = false;
      encaixar();
    });
  }

  // o vídeo acompanha o dedo e completa até a frase seguinte ao soltar
  let toque: { y: number; t: number; base: number; alvo: number | null; ativo: boolean; arraste: number } | null = null;
  hero.addEventListener(
    "touchstart",
    (e) => {
      // só com o vídeo encaixado na tela
      if (e.touches.length !== 1 || Math.abs(hero.getBoundingClientRect().top) > 2) return (toque = null);
      // um toque no botão não pode interromper a animação que ele começou
      if ((e.target as Element).closest(".hero__avancar")) return (toque = null);
      gsap.killTweensOf(estado);
      const base = paradaMaisProxima(estado.p);
      toque = { y: e.touches[0].clientY, t: performance.now(), base, alvo: null, ativo: false, arraste: 0 };
    },
    { passive: true },
  );
  hero.addEventListener(
    "touchmove",
    (e) => {
      if (!toque) return;
      const dy = toque.y - e.touches[0].clientY; // positivo: dedo subindo, avança
      if (!toque.ativo) {
        if (Math.abs(dy) < 2) return;
        const alvo = proximaParada(toque.base, dy > 0 ? 1 : -1);
        if (alvo === null) {
          toque = null;
          // antes da primeira frase volta para a abertura; depois da última o dedo rola a página
          if (dy < 0) {
            if (e.cancelable) e.preventDefault();
            trocarTela(0);
          }
          return;
        }
        toque.alvo = alvo;
        toque.ativo = true;
      }
      if (e.cancelable) e.preventDefault();
      toque.arraste = dy;
      const frac = Math.min(1, Math.max(0, Math.abs(dy) / (window.innerHeight * 0.5)));
      estado.p = toque.base + (toque.alvo! - toque.base) * frac;
      o.setProgress(estado.p);
    },
    { passive: false },
  );
  const soltar = () => {
    if (!toque) return;
    const { base, alvo, arraste, t, ativo } = toque;
    toque = null;
    if (!ativo) {
      // toque parado no meio de uma animação: ela foi interrompida e precisa terminar
      if (estado.p !== base) animarAte(base, 0.7);
      return;
    }
    const conclui = arrasteConclui(arraste, window.innerHeight, performance.now() - t);
    animarAte(conclui ? alvo! : base, 0.7);
  };
  hero.addEventListener("touchend", soltar);
  hero.addEventListener("touchcancel", soltar);
}

/** Altura visível de verdade: no Chrome do iPhone a barra de baixo cobre parte de 100svh. */
function medirTela() {
  let alturaTela = 0;
  const ajusta = () => {
    const vv = window.visualViewport;
    const medidas = [window.innerHeight, vv && vv.height * vv.scale, document.documentElement.clientHeight].filter(
      (n): n is number => !!n,
    );
    const altura = Math.floor(Math.min(...medidas));
    if (Math.abs(altura - alturaTela) < 2) return;
    alturaTela = altura;
    document.documentElement.style.setProperty("--altura-tela", `${altura}px`);
    ScrollTrigger.refresh();
  };
  ajusta();

  // a primeira medida pode sair errada: digitando o endereço, o teclado ainda está aberto ou a página
  // foi carregada antes de aparecer. Mede de novo, mas só no início da página, para a barra do
  // navegador recolhendo durante a rolagem não mexer no topo; girar a tela mede sempre
  let largura = window.innerWidth;
  let espera = 0;
  const remedir = () => {
    clearTimeout(espera);
    espera = window.setTimeout(() => {
      if (window.scrollY > 1 && window.innerWidth === largura) return;
      largura = window.innerWidth;
      ajusta();
    }, 120);
  };
  window.addEventListener("resize", remedir);
  window.visualViewport?.addEventListener("resize", remedir);
  window.addEventListener("pageshow", remedir);
  document.addEventListener("visibilitychange", remedir);
  window.addEventListener("scroll", () => window.scrollY <= 1 && remedir(), { passive: true });
  // nem todo navegador avisa a mudança de tamanho na abertura
  [300, 1000, 2500].forEach((ms) => setTimeout(remedir, ms));
}

/**
 * Cabeçalho em pílula: ganha fundo depois do topo e marca a seção que está na tela.
 * Abaixo de 1100 px o trilho com as seções desliza para o lado.
 */
export function initPilula(pilula: HTMLElement, trilho: HTMLElement, hero: HTMLElement, reduce: boolean) {
  ScrollTrigger.create({
    trigger: hero,
    start: "bottom 60%",
    // passa do fim da página, senão a pílula perde o fundo na última posição
    end: () => ScrollTrigger.maxScroll(window) + 1000,
    onToggle: (self) => {
      pilula.classList.toggle("is-solido", self.isActive);
      // o botão Próximo some ao sair do vídeo, senão aparece por trás da pílula
      hero.classList.toggle("hero--saiu", self.isActive);
    },
  });

  const links = [...trilho.querySelectorAll<HTMLAnchorElement>('nav a[href^="#"]')];
  const marcar = (ativo?: HTMLAnchorElement) => {
    links.forEach((a) => a.classList.toggle("is-ativo", a === ativo));
    if (ativo && trilho.scrollWidth > trilho.clientWidth) {
      const left = ativo.offsetLeft - (trilho.clientWidth - ativo.offsetWidth) / 2;
      trilho.scrollTo({ left, behavior: reduce ? "auto" : "smooth" });
    }
  };
  for (const a of links) {
    const sec = document.querySelector<HTMLElement>(a.getAttribute("href")!);
    if (!sec) continue;
    ScrollTrigger.create({
      trigger: sec,
      start: "top 45%",
      end: "bottom 45%",
      onToggle: (self) => {
        if (self.isActive) marcar(a);
        else if (a.classList.contains("is-ativo")) marcar();
      },
    });
  }
}

/** Links internos: rolagem suave, parando logo abaixo da pílula. */
export function initAncoras(pilula: HTMLElement, lenis?: Lenis) {
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const alvo = a.getAttribute("href")!;
      const el = alvo.length > 1 ? document.querySelector<HTMLElement>(alvo) : null;
      if (!el || !lenis) return;
      e.preventDefault();
      lenis.scrollTo(el, { offset: alvo === "#inicio" ? 0 : -(pilula.offsetHeight + 24) });
    });
  });
}
