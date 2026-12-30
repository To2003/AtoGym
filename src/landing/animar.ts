import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

/** Las tres animaciones de la página pública. Solo mueven transform y opacity. Devuelve cómo deshacerlas. */
export function animar(raiz: HTMLElement): () => void {
  const contexto = gsap.context(() => {
    hero(raiz)
    tarjetas()
    planes()
  }, raiz)
  // Mide todo con la página arriba de todo: las tarjetas pegadas dan mal si se miden a mitad de camino.
  ScrollTrigger.refresh()
  void document.fonts.ready.then(() => ScrollTrigger.refresh())
  return () => contexto.revert()
}

/** Al bajar, la persiana termina de subir y los discos llegan rodando a la barra, de adentro hacia afuera. */
function hero(raiz: HTMLElement) {
  const persiana = raiz.querySelector<HTMLElement>('.hero .persiana')!
  const barra = raiz.querySelector<SVGSVGElement>('.hero .barra-discos')!
  const abierta = () => -Number(getComputedStyle(persiana).getPropertyValue('--abre'))
  /** De fuera de la pantalla a la barra, en unidades del dibujo. */
  const lejos = () => (window.innerWidth / barra.clientWidth) * 520 + 100

  const linea = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: '.pista', start: 'top top', end: 'bottom bottom', scrub: 0.4, invalidateOnRefresh: true },
  })
  linea.fromTo(persiana, { yPercent: abierta, y: 0 }, { yPercent: -101, y: 0, duration: 0.55 }, 0)

  for (const rueda of gsap.utils.toArray<SVGGElement>('.hero .rueda')) {
    const par = Number(rueda.dataset.par)
    const lado = Number(rueda.dataset.lado)
    const svgOrigin = `${rueda.dataset.x} 100`
    const llega = 0.5 + par * 0.18
    const sale = llega - 0.36
    linea
      .fromTo(rueda, { x: () => lado * lejos(), opacity: 1 }, { x: 0, duration: 0.36, ease: 'power1.out' }, sale)
      // Gira lo que avanza: distancia sobre radio.
      .fromTo(rueda.querySelector('.gira'), { rotation: () => (lado * lejos() * 180) / (Math.PI * 90), svgOrigin }, { rotation: 0, svgOrigin, duration: 0.36, ease: 'power1.out' }, sale)
      // Se pone de canto y entra en la barra.
      .to(rueda, { scaleX: 0.18, svgOrigin, duration: 0.05 }, llega)
      .to(rueda, { opacity: 0, duration: 0.01 }, llega + 0.05)
  }
  gsap.utils.toArray<SVGGElement>('.hero .par').forEach((par, i) => {
    linea.to(par.querySelectorAll('.solido'), { opacity: 1, duration: 0.01 }, 0.5 + i * 0.18 + 0.045)
  })
  linea.to('.hero .traba', { opacity: 1, duration: 0.04 }, 0.93).to({}, { duration: 0.05 })
}

/** Cada tarjeta se achica un poco cuando la siguiente la tapa. */
function tarjetas() {
  const items = gsap.utils.toArray<HTMLElement>('.actividad')
  items.slice(0, -1).forEach((item, i) => {
    gsap.to(item.querySelector('.tarjeta'), {
      scale: 0.93,
      ease: 'none',
      scrollTrigger: { trigger: items[i + 1]!, start: 'top 85%', end: 'top 5%', scrub: true },
    })
  })
}

/** La primera vez que se ve, la barra de los planes se carga. Después responde al selector. */
function planes() {
  gsap.from('.planes .par > g', {
    x: (_, lado: SVGGElement) => (lado.classList.contains('izq') ? -160 : 160),
    opacity: 0,
    duration: 0.5,
    ease: 'power3.out',
    stagger: { each: 0.12, grid: [3, 2], axis: 'x' },
    scrollTrigger: { trigger: '.planes > .barra-discos', start: 'top 80%', once: true },
  })
}
