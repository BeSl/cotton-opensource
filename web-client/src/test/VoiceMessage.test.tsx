import { render, screen } from "@testing-library/react";
import { VoiceMessage } from "../components/VoiceMessage";

describe("VoiceMessage", () => {
  const audioSrc = "https://example.com/voice.webm";

  it("renders the voice message player", () => {
    const { container: vc } = render(<VoiceMessage src={audioSrc} isOwn={false} />);
    expect(screen.getByText("Voice message")).toBeInTheDocument();
    expect(vc.querySelector("audio")).toHaveAttribute("src", audioSrc);
  });

  it("renders play button", () => {
    render(<VoiceMessage src={audioSrc} isOwn={false} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBeGreaterThanOrEqual(1);
  });

  it("shows Tap to listen text", () => {
    render(<VoiceMessage src={audioSrc} isOwn={false} />);
    expect(screen.getByText("Tap to listen")).toBeInTheDocument();
  });

  it("renders with own styling", () => {
    render(<VoiceMessage src={audioSrc} isOwn={true} />);
    expect(screen.getByText("Voice message")).toBeInTheDocument();
  });
});
