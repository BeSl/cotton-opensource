import { render, screen } from "@testing-library/react";
import { SafeImage } from "../components/SafeImage";
import { act } from "react";

describe("SafeImage", () => {
  it("renders fallback when no src", () => {
    render(<SafeImage alt="test" fallback={<span>FB</span>} />);
    expect(screen.getByText("FB")).toBeInTheDocument();
  });

  it("renders image when src provided", () => {
    render(<SafeImage src="https://example.com/img.png" alt="test" />);
    const img = screen.getByRole("img");
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", "https://example.com/img.png");
  });

  it("renders fallback on image error", () => {
    render(<SafeImage src="broken-url" alt="test" fallback={<span>ERR</span>} />);
    const img = screen.getByRole("img");
    act(() => {
      img.dispatchEvent(new Event("error", { bubbles: true }));
    });
    expect(screen.getByText("ERR")).toBeInTheDocument();
  });
});
