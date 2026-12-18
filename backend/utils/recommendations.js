const { getNowInAppTimezone } = require("./timezone");

/**
 * Rule-based explainable provider recommendation scorer.
 * Combines explicit rules for category/location match, open future slots,
 * verified rating quality, and competitive hourly pricing.
 */
function scoreProvider(provider, { preferredCategory = "", preferredLocation = "", availableDate = "" } = {}) {
    let score = 0;
    const reasons = [];

    const avgRating = Number(provider.averageRating) || 0;
    const reviewCount = Number(provider.reviewCount) || 0;
    if (reviewCount > 0) {
        score += avgRating * 10 + Math.min(reviewCount, 20) * 0.5;
        if (avgRating >= 4.2) {
            reasons.push(`Highly rated (${avgRating.toFixed(1)}/5)`);
        }
    }

    const nowDate = getNowInAppTimezone().date;
    const futureOpenSlots = (provider.availability || []).filter(
        slot => slot && slot.isAvailable && slot.date >= nowDate
    );

    if (futureOpenSlots.length > 0) {
        score += 15 + Math.min(futureOpenSlots.length, 5) * 2;
        if (availableDate && futureOpenSlots.some(slot => slot.date === availableDate)) {
            score += 20;
            reasons.push(`Available on ${availableDate}`);
        } else {
            reasons.push(`${futureOpenSlots.length} open slot${futureOpenSlots.length === 1 ? "" : "s"}`);
        }
    }

    if (preferredCategory && provider.category && provider.category.toLowerCase() === preferredCategory.toLowerCase()) {
        score += 25;
        reasons.push(`Matches ${provider.category}`);
    }

    if (preferredLocation && provider.location && provider.location.toLowerCase().includes(preferredLocation.toLowerCase())) {
        score += 20;
        reasons.push(`Near ${provider.location}`);
    }

    const rate = Number(provider.hourlyRate) || 0;
    if (rate > 0 && rate <= 500) {
        score += 8;
        if (reasons.length < 3) {
            reasons.push("Competitive hourly rate");
        }
    }

    return {
        score: Math.round(score * 10) / 10,
        reasons: reasons.slice(0, 3)
    };
}

module.exports = {
    scoreProvider
};
