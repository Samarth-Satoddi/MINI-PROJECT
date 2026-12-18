import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import ProviderCard from "../components/ProviderCard";
import ConfirmDialog from "../components/ConfirmDialog";
import SimpleBarChart from "../components/SimpleBarChart";
import { StarRatingDisplay, StarRatingInput } from "../components/StarRating";

describe("Core UI components", () => {
  it("renders ProviderCard details and triggers favourite callback", () => {
    const onFav = vi.fn();
    const provider = {
      _id: "prov-101",
      name: "VoltCraft Electricals",
      category: "Electrician",
      location: "Indiranagar, Bangalore",
      hourlyRate: 450,
      averageRating: 4.8,
      reviewCount: 12,
      verified: true,
      openSlotsCount: 3,
      recommendationReasons: ["Top customer rating"]
    };

    render(
      <MemoryRouter>
        <ProviderCard
          provider={provider}
          isFavourite={false}
          onToggleFavourite={onFav}
          highlightReasons
        />
      </MemoryRouter>
    );

    expect(screen.getByText("VoltCraft Electricals")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("₹450/hr")).toBeInTheDocument();
    expect(screen.getByText(/3 open slots/i)).toBeInTheDocument();
    expect(screen.getByText(/Top customer rating/i)).toBeInTheDocument();

    const favBtn = screen.getByRole("button", { name: /Save VoltCraft Electricals to favourites/i });
    fireEvent.click(favBtn);
    expect(onFav).toHaveBeenCalledWith("prov-101");
  });

  it("handles StarRatingDisplay and interactive StarRatingInput", () => {
    const onChange = vi.fn();
    render(
      <div>
        <StarRatingDisplay rating={4.5} count={8} />
        <StarRatingInput value={3} onChange={onChange} />
      </div>
    );

    expect(screen.getByText("4.5")).toBeInTheDocument();
    expect(screen.getByText("(8 reviews)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "5 stars" }));
    expect(onChange).toHaveBeenCalledWith(5);
  });

  it("enforces required reason in ConfirmDialog before enabling submit", () => {
    const onConfirm = vi.fn();
    const { rerender } = render(
      <ConfirmDialog
        open
        title="Reject Application"
        message="Confirm rejecting provider?"
        confirmLabel="Reject Provider"
        reasonRequired
        reasonValue=""
        onReasonChange={() => {}}
        onConfirm={onConfirm}
        onCancel={() => {}}
      />
    );

    const confirmBtn = screen.getByRole("button", { name: "Reject Provider" });
    expect(confirmBtn).toBeDisabled();

    rerender(
      <ConfirmDialog
        open
        title="Reject Application"
        message="Confirm rejecting provider?"
        confirmLabel="Reject Provider"
        reasonRequired
        reasonValue="Missing Trade Certificate"
        onReasonChange={() => {}}
        onConfirm={onConfirm}
        onCancel={() => {}}
      />
    );

    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("renders SimpleBarChart rows and empty states cleanly", () => {
    const { rerender } = render(<SimpleBarChart title="Monthly Jobs" data={[]} emptyMessage="No jobs yet" />);
    expect(screen.getByText("No jobs yet")).toBeInTheDocument();

    rerender(
      <SimpleBarChart
        title="Monthly Jobs"
        data={[
          { label: "2026-11", value: 4, displayValue: "4 bookings" },
          { label: "2026-12", value: 8, displayValue: "8 bookings" }
        ]}
      />
    );
    expect(screen.getByText("2026-11")).toBeInTheDocument();
    expect(screen.getByText("8 bookings")).toBeInTheDocument();
  });
});
