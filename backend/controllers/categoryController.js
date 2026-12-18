const Category = require("../models/Category");
const { DEFAULT_CATEGORIES } = require("../config/constants");

async function listPublicCategories(req, res) {
    try {
        const dbCategories = await Category.find({ isActive: true }).sort({ name: 1 }).select("name slug description");
        if (dbCategories.length > 0) {
            return res.json(dbCategories);
        }
        return res.json(
            DEFAULT_CATEGORIES.map(name => ({
                name,
                slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
                description: ""
            }))
        );
    } catch (error) {
        return res.status(500).json({ message: error.message || "Failed to load categories." });
    }
}

module.exports = {
    listPublicCategories
};
