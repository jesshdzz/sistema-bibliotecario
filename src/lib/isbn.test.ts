import { describe, expect, it } from "vitest";
import { isbnValido, normalizarIsbn } from "./isbn";

describe("isbnValido", () => {
  it("ISBN-10", () => {
    expect(isbnValido("0306406152")).toBe(true);
    expect(isbnValido("080442957X")).toBe(true);
    expect(isbnValido("0306406153")).toBe(false);
  });

  it("ISBN-13", () => {
    expect(isbnValido("9780306406157")).toBe(true);
    expect(isbnValido("9780306406158")).toBe(false);
  });

  it("texto que no es ISBN", () => {
    expect(isbnValido("")).toBe(false);
    expect(isbnValido("sin isbn")).toBe(false);
    expect(isbnValido("978-0-306-40615-7")).toBe(false);
  });
});

it("normalizarIsbn quita guiones y espacios", () => {
  expect(normalizarIsbn(" 978-968-16 1062-3 ")).toBe("9789681610623");
  expect(normalizarIsbn("080442957x")).toBe("080442957X");
});
