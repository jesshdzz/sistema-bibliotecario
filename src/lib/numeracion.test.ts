import { expect, it } from "vitest";
import { saltosUtm } from "./numeracion";

it.each([
  [["84", "23007", "23008", "B-7"], []],
  [["230070"], [{ utm: "230070", siguiente: 23007 }]],
  // El orden de captura no importa: 23007 y 23008 van seguidos.
  [["230070", "23008", "23007"], [{ utm: "230070", siguiente: 23009 }]],
  // Un ISBN escaneado por error.
  [["9786071234567"], [{ utm: "9786071234567", siguiente: 23007 }]],
])("saltosUtm %j", (utms, saltos) => {
  expect(saltosUtm(utms, 23007)).toEqual(saltos);
});
