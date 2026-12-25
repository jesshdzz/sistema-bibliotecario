import { NAVEGAR } from "@/components/barra-carga";

export function onRouterTransitionStart() {
  const { dataset } = document.documentElement;
  dataset.navego = "";
  const origen = window.event?.target;
  dataset.sentido =
    (origen instanceof Element &&
      origen.closest<HTMLElement>("a[data-sentido]")?.dataset.sentido) ||
    "";
  window.dispatchEvent(new Event(NAVEGAR));
}
