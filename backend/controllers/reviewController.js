const Review = require("../models/Review");
const Booking = require("../models/Booking");
const Provider = require("../models/Provider");
const User = require("../models/User");
const { isValidObjectIdString } = require("../utils/validation");
const { findProviderForUser } = require("../services/providerService");
const { notifyProviderNewReview } = require("../services/notificationService");
const { cacheGet, cacheSet, invalidateProviderCaches, setPublicCacheHeaders } = require("../utils/cache");
const { runInBackground } = require("../utils/background");
const { generateReviewSummaryForProvider } = require("../services/aiService");

async function listProviderReviews(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const isPublicRequest = !req.headers.authorization && !req.get("x-admin-key");
        const cacheKey = `lsm:providers:reviews:${req.params.id}`;
        if (isPublicRequest) {
            const cached = await cacheGet(cacheKey);
            if (cached.hit && cached.value) {
                setPublicCacheHeaders(req, res, { sMaxAge: 60, staleWhileRevalidate: 300, cacheStatus: "HIT" });
                return res.json(cached.value);
            }
        }

        const provider = await Provider.findOne(
            { _id: req.params.id, verified: true, verificationStatus: "approved" },
            "_id"
        ).lean();
        if (!provider) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        const reviews = await Review.find({
            provider: provider._id,
            isHidden: { $ne: true }
        }).sort({ createdAt: -1 }).lean();

        if (isPublicRequest) {
            await cacheSet(cacheKey, reviews, 300);
            setPublicCacheHeaders(req, res, { sMaxAge: 60, staleWhileRevalidate: 300, cacheStatus: "MISS" });
        }
        return res.json(reviews);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to fetch reviews." });
    }
}

async function createProviderReview(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Provider Not Found" });
        }
        const provider = await Provider.findOne(
            { _id: req.params.id, verified: true, verificationStatus: "approved" },
            "_id"
        );
        if (!provider) {
            return res.status(404).json({ message: "Provider Not Found" });
        }

        if (!isValidObjectIdString(req.body.bookingId)) {
            return res.status(400).json({
                message: "A valid completed booking ID is required to leave a review"
            });
        }

        const rating = Number(req.body.rating);
        if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({ message: "Rating must be between 1 and 5." });
        }

        if (req.body.comment !== undefined && typeof req.body.comment !== "string") {
            return res.status(400).json({ message: "Comment must be text." });
        }
        const comment = typeof req.body.comment === "string" ? req.body.comment.trim().slice(0, 1000) : "";

        const booking = await Booking.findOne({
            _id: req.body.bookingId,
            provider: provider._id,
            customer: req.user.userId,
            status: "completed"
        });

        if (!booking) {
            return res.status(400).json({
                message: "A completed booking belonging to your account is required to leave a review"
            });
        }

        const existingReview = await Review.findOne({ booking: booking._id });
        if (existingReview) {
            return res.status(409).json({
                message: "You have already submitted a review for this booking."
            });
        }

        const user = await User.findById(req.user.userId);
        const reviewerName = typeof req.body.reviewerName === "string" && req.body.reviewerName.trim()
            ? req.body.reviewerName.trim()
            : (user?.name || "Customer");

        const review = await Review.create({
            provider: provider._id,
            booking: booking._id,
            customer: req.user.userId,
            reviewerName,
            rating,
            comment
        });

        await invalidateProviderCaches(provider._id);
        const providerFull = await Provider.findById(provider._id).select("name userId").lean();
        if (providerFull) {
            await runInBackground(() => notifyProviderNewReview({ provider: providerFull, review, bookingId: booking._id }));
        }
        await runInBackground(() => generateReviewSummaryForProvider(provider._id));

        return res.status(201).json({
            message: "Review Added Successfully",
            review
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: "You have already submitted a review for this booking." });
        }
        return res.status(400).json({ message: error.message || "Failed to submit review." });
    }
}

async function editReview(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Review not found." });
        }

        const review = await Review.findById(req.params.id);
        if (!review) {
            return res.status(404).json({ message: "Review not found." });
        }

        const booking = await Booking.findById(review.booking).select("customer");
        const ownerId = review.customer?.toString() || booking?.customer?.toString();
        if (!ownerId || ownerId !== req.user.userId) {
            return res.status(403).json({ message: "Forbidden. You can only edit your own reviews." });
        }

        if (req.body.rating !== undefined) {
            const rating = Number(req.body.rating);
            if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
                return res.status(400).json({ message: "Rating must be between 1 and 5." });
            }
            review.rating = rating;
        }
        if (req.body.comment !== undefined) {
            if (typeof req.body.comment !== "string") {
                return res.status(400).json({ message: "Comment must be text." });
            }
            review.comment = req.body.comment.trim().slice(0, 1000);
        }
        review.editedAt = new Date();
        await review.save();
        await invalidateProviderCaches(review.provider);

        return res.json({ message: "Review updated successfully.", review });
    } catch (error) {
        return res.status(400).json({ message: error.message || "Failed to update review." });
    }
}

async function replyToReview(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Review not found." });
        }
        const { replyText } = req.body;
        if (typeof replyText !== "string" || !replyText.trim()) {
            return res.status(400).json({ message: "Reply message cannot be empty." });
        }

        const review = await Review.findById(req.params.id);
        if (!review) {
            return res.status(404).json({ message: "Review not found." });
        }

        const provider = await findProviderForUser(req.user.userId);
        if (!provider || review.provider.toString() !== provider._id.toString()) {
            return res.status(403).json({ message: "Forbidden. You can only reply to reviews for your own profile." });
        }

        review.providerReply = {
            text: replyText.trim().slice(0, 600),
            repliedAt: new Date()
        };
        await review.save();
        await invalidateProviderCaches(review.provider);

        return res.json({ message: "Reply posted successfully.", review });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to post reply." });
    }
}

async function reportReview(req, res) {
    try {
        if (!isValidObjectIdString(req.params.id)) {
            return res.status(404).json({ message: "Review not found." });
        }
        const reason = typeof req.body.reason === "string" && req.body.reason.trim()
            ? req.body.reason.trim().slice(0, 300)
            : "Reported for moderation review";

        const review = await Review.findByIdAndUpdate(
            req.params.id,
            { reported: true, reportReason: reason },
            { returnDocument: "after" }
        );
        if (!review) {
            return res.status(404).json({ message: "Review not found." });
        }

        return res.json({ message: "Review flagged for admin moderation.", review });
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to report review." });
    }
}

module.exports = {
    listProviderReviews,
    createProviderReview,
    editReview,
    replyToReview,
    reportReview
};
