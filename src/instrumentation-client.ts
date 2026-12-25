import { NAVEGAR } from "@/components/barra-carga";

export function onRouterTransitionStart() {
  document.documentElement.dataset.navego = "";
  window.dispatchEvent(new Event(NAVEGAR));
}
