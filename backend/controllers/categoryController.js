const Category = require("../models/Category");
const { DEFAULT_CATEGORIES } = require("../config/constants");
const { cacheGet, cacheSet, setPublicCacheHeaders } = require("../utils/cache");

async function listPublicCategories(req, res) {
    try {
        const isPublicRequest = !req.headers.authorization && !req.get("x-admin-key");
        const cacheKey = "lsm:categories:public";

        if (isPublicRequest) {
            const cached = await cacheGet(cacheKey);
            if (cached.hit && cached.value) {
                setPublicCacheHeaders(req, res, { sMaxAge: 60, staleWhileRevalidate: 300, cacheStatus: "HIT" });
                return res.json(cached.value);
            }
        }

        const dbCategories = await Category.find({ isActive: true }).sort({ name: 1 }).select("name slug description").lean();
        const result = dbCategories.length > 0
            ? dbCategories
            : DEFAULT_CATEGORIES.map(name => ({
                name,
                slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
                description: ""
            }));

        if (isPublicRequest) {
            await cacheSet(cacheKey, result, 300);
            setPublicCacheHeaders(req, res, { sMaxAge: 60, staleWhileRevalidate: 300, cacheStatus: "MISS" });
        }

        return res.json(result);
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to load categories." });
    }
}

module.exports = {
    listPublicCategories
};
