import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PLATFORM_LOGO_HANDLES } from "../../e2e/data/common/handles";

import { PlatformLogo } from "./PlatformLogo";

/** First path of the bundled vendor wordmark; the neutral placeholder must never render it. */
const VENDOR_WORDMARK_PATH = 'path[d^="M41.2045"]';

const mocks = vi.hoisted(() => ({
  fullLogoUrl: null as string | null,
  signetLogoUrl: null as string | null,
  isLoading: false,
  isSignetLoading: false,
}));

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("~/hooks/usePlatformLogo", () => ({
  usePlatformLogo: () => ({ data: mocks.fullLogoUrl, isLoading: mocks.isLoading }),
}));
vi.mock("~/api/queries", () => ({
  usePlatformSimpleLogo: () => ({
    data: mocks.signetLogoUrl,
    isLoading: mocks.isSignetLoading,
  }),
}));

describe("PlatformLogo placeholders", () => {
  beforeEach(() => {
    mocks.fullLogoUrl = null;
    mocks.signetLogoUrl = null;
    mocks.isLoading = false;
    mocks.isSignetLoading = false;
  });

  it("keeps the wordmark slot but renders a neutral placeholder", () => {
    render(<PlatformLogo />);

    const logo = screen.getByTestId(PLATFORM_LOGO_HANDLES.DEFAULT);

    expect(logo.tagName.toLowerCase()).toBe("svg");
    expect(logo.querySelector(VENDOR_WORDMARK_PATH)).toBeNull();
    expect(logo.querySelectorAll("rect")).not.toHaveLength(0);
  });

  it("keeps the signet slot but renders a neutral placeholder", () => {
    render(<PlatformLogo variant="signet" />);

    const signet = screen.getByTestId(PLATFORM_LOGO_HANDLES.DEFAULT_SIGNET);

    expect(signet.tagName.toLowerCase()).toBe("svg");
    expect(signet.querySelector(VENDOR_WORDMARK_PATH)).toBeNull();
    expect(signet.querySelectorAll("rect")).not.toHaveLength(0);
  });

  it("renders the tenant logo instead of the placeholder once one is uploaded", () => {
    mocks.fullLogoUrl = "https://cdn.example.test/tenant-logo.svg";

    render(<PlatformLogo />);

    expect(screen.getByTestId(PLATFORM_LOGO_HANDLES.CUSTOM)).toHaveAttribute(
      "src",
      "https://cdn.example.test/tenant-logo.svg",
    );
    expect(screen.queryByTestId(PLATFORM_LOGO_HANDLES.DEFAULT)).not.toBeInTheDocument();
  });
});
