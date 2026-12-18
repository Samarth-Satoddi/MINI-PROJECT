import EventSection from "../components/EventSection";
import Hero from "../components/Hero";

function HomePage({ providers, providersLoaded }) {
    return (
        <main className="home-page page-enter">
            <Hero
                title="Good local help. Booked simply."
                description="Find an electrician, a tutor, a cleaner, or the right person for the job. Compare verified profiles, check real availability, and request a time that suits you."
            />
            <div className="directory-wrap">
                <EventSection providers={providers} providersLoaded={providersLoaded} />
            </div>
        </main>
    );
}

export default HomePage;