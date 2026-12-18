import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { SERVICE_CATEGORIES } from "../config/categories";
import { MapPinIcon, SearchIcon, ShieldCheckIcon } from "./Icons";

export default function Hero() {
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState("");
  const [cityText, setCityText] = useState("");

  function handleSearchSubmit(e) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchText.trim()) params.set("search", searchText.trim());
    if (cityText.trim()) params.set("location", cityText.trim());
    navigate(`/services${params.toString() ? `?${params.toString()}` : ""}`);
  }

  return (
    <section className="hero">
      <div className="hero-inner">
        <span className="hero-eyebrow">
          <ShieldCheckIcon size={15} /> Admin-Verified Local Service Specialists
        </span>
        <h1>Find Trusted Local Home &amp; Repair Services Near You</h1>
        <p>
          Browse verified professionals, inspect transparent service rates, compare ratings, and reserve confirmed appointment slots with instant double-booking protection.
        </p>

        <form className="hero-search-bar" onSubmit={handleSearchSubmit} role="search" aria-label="Quick provider search">
          <div className="hero-input-wrap">
            <SearchIcon size={17} />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="What do you need? (e.g. Electrician, AC repair)"
              aria-label="Search service or provider name"
            />
          </div>
          <div className="hero-input-wrap hero-location-wrap">
            <MapPinIcon size={17} />
            <input
              type="text"
              value={cityText}
              onChange={(e) => setCityText(e.target.value)}
              placeholder="City / Area (e.g. Bangalore)"
              aria-label="Filter by city or locality"
            />
          </div>
          <button type="submit" className="hero-button">
            Search Services
          </button>
        </form>

        <div className="hero-quick-categories" aria-label="Popular categories">
          <span>Popular:</span>
          {SERVICE_CATEGORIES.slice(0, 6).map((cat) => (
            <Link key={cat} to={`/services?category=${encodeURIComponent(cat)}`} className="hero-cat-pill">
              {cat}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
