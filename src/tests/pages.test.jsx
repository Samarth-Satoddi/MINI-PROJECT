import { describe, expect, it } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import { AuthProvider } from "../context/AuthContext";
import { ThemeProvider, useTheme } from "../context/ThemeContext";
import ProtectedRoute from "../components/ProtectedRoute";
import HelpFaqPage from "../pages/HelpFaqPage";
import NotFoundPage from "../pages/NotFoundPage";

function ThemeProbe() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button type="button" onClick={toggleTheme}>
      Current Theme: {theme}
    </button>
  );
}

describe("Pages, Theme & Route Guards", () => {
  it("toggles dark and light mode and updates document attributes", () => {
    localStorage.removeItem("lsm-theme");
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );

    const btn = screen.getByRole("button", { name: /Current Theme:/i });
    expect(btn).toHaveTextContent("Current Theme: light");
    fireEvent.click(btn);
    expect(btn).toHaveTextContent("Current Theme: dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem("lsm-theme")).toBe("dark");
  });

  it("redirects unauthenticated visitors on ProtectedRoute to customer login", () => {
    localStorage.removeItem("token");
    render(
      <MemoryRouter initialEntries={["/bookings"]}>
        <AuthProvider>
          <Routes>
            <Route
              path="/bookings"
              element={
                <ProtectedRoute allowedRoles={["customer"]}>
                  <div>Protected Bookings Content</div>
                </ProtectedRoute>
              }
            />
            <Route path="/customer/login" element={<div>Customer Login Screen</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText("Customer Login Screen")).toBeInTheDocument();
  });

  it("filters FAQs dynamically on HelpFaqPage", () => {
    render(
      <MemoryRouter>
        <HelpFaqPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/double booking/i)).toBeInTheDocument();
    const searchBox = screen.getByPlaceholderText(/Search help topics/i);
    fireEvent.change(searchBox, { target: { value: "Asia/Kolkata" } });
    expect(screen.getByText(/timezone are appointment dates/i)).toBeInTheDocument();
    expect(screen.queryByText(/awaiting administrator verification/i)).not.toBeInTheDocument();
  });

  it("renders branded 404 NotFoundPage cleanly", () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>
    );

    expect(screen.getByText("404")).toBeInTheDocument();
    expect(screen.getByText("Page Not Found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Find Services/i })).toBeInTheDocument();
  });
});
