import { render } from "@testing-library/react";
import { LiquidGlassFilter } from "../components/LiquidGlassFilter";

describe("LiquidGlassFilter", () => {
  it("renders SVG filter definition", () => {
    const { container } = render(<LiquidGlassFilter />);
    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("contains the liquidGlass filter id", () => {
    const { container } = render(<LiquidGlassFilter />);
    const filter = container.querySelector("#liquidGlass");
    expect(filter).toBeInTheDocument();
  });

  it("is visually hidden", () => {
    const { container } = render(<LiquidGlassFilter />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveStyle({ position: "absolute", width: "0px", height: "0px" });
  });
});
